import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const CLIENT_ID = Deno.env.get("ZOHO_CLIENT_ID") || "";
const CLIENT_SECRET = Deno.env.get("ZOHO_CLIENT_SECRET") || "";
const REDIRECT_URI = Deno.env.get("ZOHO_REDIRECT_URI") ||
  "https://xjgdybwdjpnfqehsrofq.supabase.co/functions/v1/zoho-mail-oauth";
const DEFAULT_ACCOUNTS_SERVER = Deno.env.get("ZOHO_ACCOUNTS_SERVER") || "https://accounts.zoho.eu";
const ADMIN_EMAIL = "vjcloudtech@vjct.co.uk";
const SCOPES = [
  "ZohoMail.accounts.READ",
  "ZohoMail.folders.READ",
  "ZohoMail.messages.READ",
  "ZohoMail.messages.CREATE",
].join(",");
const CORS = {
  "Access-Control-Allow-Origin": "https://vjct.co.uk",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const redirect = (url: string) => new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });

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
    headers: {
      apikey: SERVICE_KEY,
      Authorization: "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
      Prefer: prefer,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("Secure integration storage failed (" + response.status + ").");
  return raw ? JSON.parse(raw) : null;
}
function accountsServer(value: string | null) {
  const candidate = value || DEFAULT_ACCOUNTS_SERVER;
  const allowed = new Set([
    "https://accounts.zoho.eu", "https://accounts.zoho.uk",
    "https://accounts.zoho.com", "https://accounts.zoho.in",
    "https://accounts.zoho.com.au", "https://accounts.zoho.jp",
    "https://accounts.zoho.sa", "https://accounts.zohocloud.ca",
  ]);
  if (!allowed.has(candidate.replace(/\/+$/, ""))) throw new Error("Unsupported Zoho data-centre endpoint.");
  return candidate.replace(/\/+$/, "");
}
function mailServer(accounts: string) {
  const host = new URL(accounts).hostname;
  const suffix = host.replace("accounts.", "");
  return "https://mail." + suffix;
}
async function begin(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const user = token ? await verifyAdmin(token) : null;
  if (!user) return json({ error: "VJCT administrator sign-in required." }, 401);
  if (!CLIENT_ID || !CLIENT_SECRET) {
    return json({
      error: "Zoho OAuth app credentials are not configured in Supabase yet.",
      redirect_uri: REDIRECT_URI,
      required_secrets: ["ZOHO_CLIENT_ID", "ZOHO_CLIENT_SECRET"],
    }, 409);
  }
  const state = crypto.randomUUID() + "." + crypto.randomUUID();
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await db("zoho_oauth_states", "POST", [{ state, user_id: user.id, expires_at: expires }], "return=minimal");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    scope: SCOPES,
    redirect_uri: REDIRECT_URI,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return json({ authorization_url: accountsServer(null) + "/oauth/v2/auth?" + params.toString(), redirect_uri: REDIRECT_URI, scopes: SCOPES.split(",") });
}
async function finish(url: URL) {
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  const error = url.searchParams.get("error");
  const done = (status: string, message: string) =>
    redirect("https://vjct.co.uk/command-centre.html?zoho=" + encodeURIComponent(status) + "&message=" + encodeURIComponent(message));
  if (error) return done("error", "Zoho authorisation was not granted.");
  if (!state || !code) return done("error", "Zoho callback was missing its authorisation code or state.");
  if (!CLIENT_ID || !CLIENT_SECRET) return done("error", "Zoho OAuth app credentials are not configured in Supabase.");

  const states = await db("zoho_oauth_states?state=eq." + encodeURIComponent(state) + "&select=state,user_id,expires_at,used_at");
  const record = Array.isArray(states) ? states[0] : null;
  if (!record || record.used_at || new Date(record.expires_at).getTime() < Date.now()) {
    return done("error", "The Zoho authorisation session expired or was already used. Start again from Settings.");
  }
  await db("zoho_oauth_states?state=eq." + encodeURIComponent(state) + "&used_at=is.null", "PATCH", { used_at: new Date().toISOString() }, "return=minimal");

  try {
    const accounts = accountsServer(url.searchParams.get("accounts-server"));
    const form = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      redirect_uri: REDIRECT_URI,
      code,
    });
    const tokenResponse = await fetch(accounts + "/oauth/v2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.refresh_token || !token.access_token) {
      console.error("Zoho OAuth token exchange failed:", token.error || tokenResponse.status);
      return done("error", "Zoho token exchange failed. Check the client credentials and exact redirect URI.");
    }

    const mailBase = mailServer(accounts);
    const accountResponse = await fetch(mailBase + "/api/accounts", {
      headers: { Authorization: "Zoho-oauthtoken " + token.access_token },
    });
    const accountPayload = await accountResponse.json();
    if (!accountResponse.ok) {
      console.error("Zoho Mail account verification failed:", accountResponse.status);
      return done("error", "Zoho authorised the app, but the mailbox could not be verified. Check the Mail API scopes and data centre.");
    }
    const account = accountPayload.data?.[0] || accountPayload.data?.accounts?.[0] || accountPayload.data || {};
    const mailbox = String(account.primaryEmailAddress || account.emailAddress || account.mailboxAddress || account.accountName || "");
    const accountId = String(account.accountId || "");
    if (!accountId) return done("error", "Zoho authorised the app, but no mailbox account ID was returned.");

    const saved = await fetch(PROJECT_URL + "/rest/v1/rpc/store_vjct_zoho_refresh_token", {
      method: "POST",
      headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        p_refresh_token: token.refresh_token,
        p_api_domain: mailBase,
        p_accounts_server: accounts,
        p_mailbox: mailbox,
        p_account_id: accountId,
        p_user_id: record.user_id,
      }),
    });
    if (!saved.ok) {
      console.error("Zoho refresh token vault save failed:", saved.status);
      return done("error", "Mailbox authorisation succeeded, but secure token storage failed. Contact the VJCT administrator.");
    }
    return done("connected", "Zoho Mail connected for " + (mailbox || "the authorised mailbox") + ". Inbox sync is read-only; sending remains approval-gated.");
  } catch (error) {
    console.error("Zoho OAuth callback failed:", error);
    return done("error", "Zoho connection could not be completed. Check the Zoho app setup and try again.");
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!PROJECT_URL || !SERVICE_KEY || !ANON_KEY) return json({ error: "Supabase function environment is incomplete." }, 500);
  if (req.method === "GET") return await finish(new URL(req.url));
  if (req.method === "POST") {
    let payload: Record<string, unknown> = {};
    try { payload = await req.json(); } catch { /* Empty request body. */ }
    if (payload.action !== "start") return json({ error: "Unsupported Zoho OAuth action." }, 400);
    return await begin(req);
  }
  return json({ error: "Method not allowed." }, 405);
});
