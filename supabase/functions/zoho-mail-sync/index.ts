import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const CLIENT_ID = Deno.env.get("ZOHO_CLIENT_ID") || "";
const CLIENT_SECRET = Deno.env.get("ZOHO_CLIENT_SECRET") || "";
const ADMIN_EMAIL = "vjcloudtech@vjct.co.uk";
const CORS = {
  "Access-Control-Allow-Origin": "https://vjct.co.uk",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

function jwtClaims(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1];
    const normal = part.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(normal.padEnd(Math.ceil(normal.length / 4) * 4, "=")));
  } catch { return {}; }
}
async function verifyAdmin(token: string) {
  if (jwtClaims(token).aal !== "aal2") return null;
  const response = await fetch(PROJECT_URL + "/auth/v1/user", {
    headers: { apikey: ANON_KEY, Authorization: "Bearer " + token },
  });
  if (!response.ok) return null;
  const user = await response.json();
  return String(user.email || "").toLowerCase() === ADMIN_EMAIL ? user : null;
}
async function db(path: string, method = "GET", body?: unknown, prefer = "return=representation") {
  const response = await fetch(PROJECT_URL + "/rest/v1/" + path, {
    method,
    headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json", Prefer: prefer },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("Secure mailbox sync storage failed (" + response.status + ").");
  return raw ? JSON.parse(raw) : null;
}
function asArray(payload: any): any[] {
  const candidates = [
    payload, payload?.data, payload?.data?.data,
    payload?.data?.folders, payload?.data?.folder, payload?.data?.messages,
    payload?.data?.message, payload?.data?.accounts,
  ];
  return candidates.find(Array.isArray) || [];
}
function isoDate(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  const parsed = Number.isFinite(number)
    ? new Date(number > 1000000000000 ? number : number > 1000000000 ? number * 1000 : String(value))
    : new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
async function zohoFetch(base: string, path: string, accessToken: string) {
  const response = await fetch(base + path, {
    headers: { Authorization: "Zoho-oauthtoken " + accessToken, Accept: "application/json" },
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("Zoho Mail API returned HTTP " + response.status + ".");
  try { return JSON.parse(raw); } catch { throw new Error("Zoho Mail returned an unreadable response."); }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!PROJECT_URL || !SERVICE_KEY || !ANON_KEY || !CLIENT_ID || !CLIENT_SECRET) {
    return json({ error: "Zoho Mail integration credentials are not fully configured." }, 503);
  }
  try {
    const cronHeader = req.headers.get("x-vjct-cron-secret") || "";
    let isCron = false;
    if (cronHeader) {
      const check = await fetch(PROJECT_URL + "/rest/v1/rpc/validate_vjct_scheduler_secret", {
        method: "POST",
        headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ p_candidate: cronHeader }),
      });
      if (check.ok) isCron = (await check.json()) === true;
    }
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const user = !isCron && bearer ? await verifyAdmin(bearer) : null;
    if (!isCron && !user) return json({ error: "VJCT administrator sign-in required." }, 401);

    const integrations = await db("integrations?provider=eq.zoho_mail&integration_name=eq.Zoho%20Mail&select=configuration,status,created_by");
    const integration = Array.isArray(integrations) ? integrations[0] : null;
    if (!integration || integration.status !== "connected") {
      return json({ error: "Zoho Mail has not been authorised for the website yet. Connect it from Settings first." }, 409);
    }
    const config = integration.configuration || {};
    const ownerId = user?.id || integration.created_by;
    if (!ownerId) return json({ error: "Zoho integration owner is not recorded. Reconnect Zoho Mail." }, 409);
    const refreshRows = await db("rpc/get_vjct_zoho_refresh_token", "POST", {});
    const refreshToken = typeof refreshRows === "string" ? refreshRows : String(refreshRows || "");
    if (!refreshToken || refreshToken === "null") return json({ error: "The secure Zoho refresh token is missing. Reconnect Zoho Mail." }, 409);

    const accountsServer = String(config.accounts_server || "https://accounts.zoho.eu");
    const form = new URLSearchParams({
      grant_type: "refresh_token",
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: refreshToken,
    });
    const tokenResponse = await fetch(accountsServer + "/oauth/v2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const tokenPayload = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenPayload.access_token) {
      const tokenError = String(tokenPayload.error || "");
      console.error("Zoho token refresh failed:", tokenError || tokenResponse.status);
      if (["invalid_code", "invalid_grant"].includes(tokenError.toLowerCase())) {
        try {
          await db(
            "integrations?provider=eq.zoho_mail&integration_name=eq.Zoho%20Mail",
            "PATCH",
            { status: "error", updated_at: new Date().toISOString() },
            "return=minimal",
          );
        } catch (statusError) {
          console.error("Could not mark Zoho Mail as requiring reconnection:", statusError);
        }
        return json({ error: "The saved Zoho refresh token is no longer valid. Reconnect Zoho Mail from Settings." }, 502);
      }
      return json({ error: "Zoho access could not be refreshed. Check the Zoho connection settings and reconnect if needed." }, 502);
    }

    const base = String(config.api_domain || "");
    if (!/^https:\/\/mail\.zoho\.(eu|uk|com|in|com\.au|jp|sa)$/.test(base)) {
      return json({ error: "Saved Zoho Mail data-centre URL is invalid. Reconnect Zoho Mail." }, 500);
    }
    const accountId = String(config.account_id || "");
    if (!accountId) return json({ error: "Zoho Mail account ID is missing. Reconnect Zoho Mail." }, 500);

    const folderPayload = await zohoFetch(base, "/api/accounts/" + encodeURIComponent(accountId) + "/folders", tokenPayload.access_token);
    const folders = asArray(folderPayload);
    const inbox = folders.find((folder) => String(folder.folderName || folder.name || "").toLowerCase() === "inbox");
    if (!inbox?.folderId) return json({ error: "Zoho Mail Inbox folder was not found." }, 502);

    const query = new URLSearchParams({
      folderId: String(inbox.folderId),
      limit: "50",
      start: "1",
      sortBy: "time",
      sortOrder: "false",
    });
    const messagePayload = await zohoFetch(
      base,
      "/api/accounts/" + encodeURIComponent(accountId) + "/messages/view?" + query.toString(),
      tokenPayload.access_token,
    );
    const messages = asArray(messagePayload).slice(0, 50);
    const rows = messages.map((message) => ({
      provider: "zoho_mail",
      provider_message_id: String(message.messageId || message.messageID || ""),
      thread_id: message.threadId ? String(message.threadId) : null,
      sender: String(message.fromAddress || message.sender || ""),
      recipients: message.toAddress ? [{ address: String(message.toAddress) }] : [],
      subject: String(message.subject || "(No subject)").slice(0, 500),
      received_at: isoDate(message.receivedTime || message.receivedDate || message.sentDateInGMT),
      category: "inbound",
      priority: message.flagId === 2 ? "high" : "normal",
      summary: String(message.summary || message.snippet || "").slice(0, 1000),
      extracted_actions: [],
      metadata: {
        folder_id: String(inbox.folderId),
        read: Boolean(message.isRead),
        has_attachment: Boolean(message.hasAttachment),
        synced_by: "VJCT Zoho Mail OAuth",
      },
      owner_id: ownerId,
    })).filter((row) => row.provider_message_id);

    if (rows.length) {
      await db("email_records?on_conflict=provider,provider_message_id", "POST", rows, "resolution=merge-duplicates,return=minimal");
    }
    await db("integrations?provider=eq.zoho_mail&integration_name=eq.Zoho%20Mail", "PATCH", { last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString() }, "return=minimal");

    return json({ success: true, synced: rows.length, mailbox: String(config.mailbox || ""), message: "Zoho inbox metadata synchronised. No email was sent or modified." });
  } catch (error) {
    console.error("Zoho Mail sync failed:", error);
    return json({ error: error instanceof Error ? error.message : "Mailbox synchronisation failed." }, 500);
  }
});
