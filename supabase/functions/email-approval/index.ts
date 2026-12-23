import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const ZOHO_CLIENT_ID = Deno.env.get("ZOHO_CLIENT_ID") || "";
const ZOHO_CLIENT_SECRET = Deno.env.get("ZOHO_CLIENT_SECRET") || "";
const ADMIN = "vjcloudtech@vjct.co.uk";
const ORIGIN = "https://vjct.co.uk";
const CORS = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-vjct-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const enc = (s: string) => new TextEncoder().encode(s);
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", enc(value));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2,"0")).join("");
};
function decodeJwt(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1];
    const normal = part.replace(/-/g,"+").replace(/_/g,"/");
    return JSON.parse(atob(normal.padEnd(Math.ceil(normal.length/4)*4,"=")));
  } catch { return {}; }
}
async function verifyAdmin(token: string) {
  const claims = decodeJwt(token);
  if (claims.aal !== "aal2") return null;
  const response = await fetch(PROJECT_URL + "/auth/v1/user", {
    headers: { apikey: ANON_KEY, Authorization: "Bearer " + token },
  });
  if (!response.ok) return null;
  const user = await response.json();
  return String(user.email || "").toLowerCase() === ADMIN ? user : null;
}
async function verifySchedulerSecret(candidate: string): Promise<boolean> {
  if (!candidate || !SERVICE_KEY) return false;
  const response = await fetch(PROJECT_URL + "/rest/v1/rpc/validate_vjct_scheduler_secret", {
    method: "POST",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_candidate: candidate }),
  });
  if (!response.ok) return false;
  return await response.json() === true;
}
async function db(path: string, method = "GET", body?: unknown, prefer = "return=representation") {
  const response = await fetch(PROJECT_URL + "/rest/v1/" + path, {
    method,
    headers: {
      apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json", Prefer: prefer,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("Secure approval storage failed (" + response.status + ").");
  return raw ? JSON.parse(raw) : null;
}
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]!));
}
async function zohoAccess(config: Record<string, unknown>) {
  if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET) throw new Error("Zoho OAuth credentials are not configured.");
  const refresh = await db("rpc/get_vjct_zoho_refresh_token", "POST", {});
  const refreshToken = typeof refresh === "string" ? refresh : String(refresh || "");
  if (!refreshToken || refreshToken === "null") throw new Error("Zoho refresh token is missing. Reconnect Zoho Mail.");
  const accounts = String(config.accounts_server || "https://accounts.zoho.eu");
  const form = new URLSearchParams({
    grant_type: "refresh_token", client_id: ZOHO_CLIENT_ID,
    client_secret: ZOHO_CLIENT_SECRET, refresh_token: refreshToken,
  });
  const response = await fetch(accounts + "/oauth/v2/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form,
  });
  const payload = await response.json();
  if (!response.ok || !payload.access_token) throw new Error("Zoho access refresh failed. Reconnect Zoho Mail.");
  return { accessToken: String(payload.access_token), base: String(config.api_domain || ""), accountId: String(config.account_id || ""), mailbox: String(config.mailbox || "") };
}
async function sendZoho(to: string, subject: string, content: string, format: "html" | "plaintext" = "plaintext") {
  const rows = await db("integrations?provider=eq.zoho_mail&integration_name=eq.Zoho%20Mail&select=configuration,status");
  const integration = Array.isArray(rows) ? rows[0] : null;
  if (!integration || integration.status !== "connected") throw new Error("Zoho Mail is not connected. Connect it in Command Centre Settings.");
  const zoho = await zohoAccess(integration.configuration || {});
  if (zoho.mailbox.toLowerCase() !== ADMIN) throw new Error("The authorised Zoho sender must be vjcloudtech@vjct.co.uk. Reconnect the correct VJCT mailbox.");
  if (!/^https:\/\/mail\.zoho\.(eu|uk|com|in|com\.au|jp|sa)$/.test(zoho.base) || !zoho.accountId || !zoho.mailbox) {
    throw new Error("Saved Zoho mailbox details are incomplete. Reconnect Zoho Mail.");
  }
  const response = await fetch(zoho.base + "/api/accounts/" + encodeURIComponent(zoho.accountId) + "/messages", {
    method: "POST",
    headers: { Authorization: "Zoho-oauthtoken " + zoho.accessToken, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ fromAddress: zoho.mailbox, toAddress: to, subject, content, mailFormat: format }),
  });
  const result = await response.json().catch(() => ({}));
  const code = Number(result?.status?.code ?? result?.data?.status?.code ?? 0);
  if (!response.ok || (code && code !== 200)) {
    const message = String(result?.status?.description || result?.message || "");
    throw new Error(message || "Zoho Mail could not send the message. Confirm the messages.CREATE permission by reconnecting Zoho.");
  }
  return { messageId: String(result?.data?.messageId || result?.messageId || ""), mailbox: zoho.mailbox };
}
async function audit(id: string, action: string, actor: string | null, hash: string | null, details: Record<string, unknown> = {}) {
  await db("email_approval_audit", "POST", [{
    approval_request_id: id, action, actor_user_id: actor, payload_sha256: hash, details,
  }], "return=minimal");
}
function approvalUrl(id: string, action: string) {
  return ORIGIN + "/email-approval.html?id=" + encodeURIComponent(id) + "&action=" + encodeURIComponent(action);
}
async function notifyDirector(id: string, email: Record<string, string>) {
  const subject = "VJCT email approval required: " + email.subject;
  const link = (action: string, label: string, color: string) =>
    '<a href="' + approvalUrl(id, action) + '" style="display:inline-block;margin:6px 8px 6px 0;padding:12px 18px;background:' + color + ';color:#fff;text-decoration:none;border-radius:7px;font-weight:600">' + label + '</a>';
  const html = '<div style="font-family:Arial,sans-serif;color:#18324b;max-width:680px;margin:auto">' +
    '<h2>VJ CloudTech · Director approval</h2><p>An outgoing email is waiting for your review. Nothing has been sent.</p>' +
    '<p><b>To:</b> ' + escapeHtml(email.to) + '</p><p><b>Subject:</b> ' + escapeHtml(email.subject) + '</p>' +
    '<div style="white-space:pre-wrap;background:#f3f7fb;padding:16px;border-radius:8px">' + escapeHtml(email.body) + '</div>' +
    '<p>Choose an action. Each link opens the secure VJCT approval page; opening a link does not itself approve or send anything.</p>' +
    link("approve", "Review & Approve", "#1767b1") +
    link("deny", "Review & Deny", "#6b7280") +
    '<p style="font-size:12px;color:#667">Approval applies only to this exact recipient, subject and message version. No email is sent until the Director approves it.</p></div>';
  try {
    await sendZoho(ADMIN, subject, html, "html");
    return { provider: "zoho" };
  } catch (zohoError) {
    if (!RESEND_API_KEY) throw zohoError;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": "vjct-approval-notification-" + id,
      },
      body: JSON.stringify({
        from: "VJ CloudTech <notifications@vjct.co.uk>",
        to: [ADMIN],
        subject,
        html,
      }),
    });
    if (!response.ok) throw new Error("Director notification failed through Zoho and Resend (" + response.status + ").");
    return { provider: "resend" };
  }
}
function validateEmail(value: unknown) {
  const email = String(value || "").trim();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid recipient email address.");
  return email;
}
function validateDraft(input: Record<string, unknown>) {
  const to = validateEmail(input.to);
  const subject = String(input.subject || "").trim();
  const body = String(input.body || "").trim();
  if (!subject || subject.length > 300) throw new Error("Subject is required and must be under 300 characters.");
  if (!body || body.length > 50000) throw new Error("Email body is required and must be under 50,000 characters.");
  return { to, subject, body };
}
async function createRequest(draft: {to:string;subject:string;body:string}, actor: string | null, agent: string | null = null, sourceEmailId: string | null = null) {
  const canonical = JSON.stringify({ to: draft.to, subject: draft.subject, body: draft.body });
  const hash = await sha256(canonical);
  const rows = await db("approval_requests", "POST", [{
    action_type: "outgoing_email",
    title: draft.subject,
    description: "Email to " + draft.to + " · awaiting Director approval",
    payload: { email: draft, version: 1, payload_sha256: hash, channel: "zoho_mail", ...(sourceEmailId ? { source_email_id: sourceEmailId } : {}) },
    status: "pending",
    requested_by_agent: agent,
    requested_by_user: actor,
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  }]);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row?.id) throw new Error("Could not create the approval request.");
  await audit(row.id, "created", actor, hash, { recipient: draft.to, subject: draft.subject });
  return row;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!PROJECT_URL || !SERVICE_KEY || !ANON_KEY) return json({ error: "Secure approval service is not configured." }, 503);
  const schedulerSecret = req.headers.get("x-vjct-cron-secret") || "";
  let internalCreate = false;
  if (schedulerSecret) {
    try { internalCreate = await verifySchedulerSecret(schedulerSecret); }
    catch { internalCreate = false; }
  }
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const user = token ? await verifyAdmin(token) : null;
  if (!user && !internalCreate) return json({ error: "VJCT Director sign-in with OneAuth (AAL2) is required, or use the trusted internal request route." }, 401);
  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ error: "Invalid request body." }, 400); }
  if (internalCreate && input.action !== "create") return json({ error: "The internal request route can only create pending approvals." }, 403);
  const actor = user ? String(user.id) : null;
  try {
    if (input.action === "create") {
      const draft = validateDraft(input.email as Record<string, unknown> || {});
      const sourceEmailId = String(input.source_email_id || "").trim() || null;
      if (sourceEmailId) {
        const existing = await db("approval_requests?status=eq.pending&payload->>source_email_id=eq." + encodeURIComponent(sourceEmailId) + "&select=id,status&limit=1");
        if (Array.isArray(existing) && existing[0]?.id) {
          return json({ success: true, id: existing[0].id, status: "pending", reused: true, notification_sent: false });
        }
      }
      const requestedAgent = internalCreate && input.agent_id === "VJCT-AGENT-008" ? "VJCT-AGENT-008" : internalCreate ? "VJCT-ASSISTANT" : null;
      const row = await createRequest(draft, actor, requestedAgent, sourceEmailId);
      try {
        const notification = await notifyDirector(row.id, draft);
        await audit(row.id, "notification_sent", actor, row.payload?.payload_sha256 || null, { provider: notification.provider });
        return json({ success: true, id: row.id, status: "pending", notification_sent: true, notification_provider: notification.provider });
      } catch (error) {
        return json({ success: true, id: row.id, status: "pending", notification_sent: false, notification_error: error instanceof Error ? error.message : "Director notification failed." }, 200);
      }
    }
    const id = String(input.id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)) return json({ error: "Invalid approval request." }, 400);
    const found = await db("approval_requests?id=eq." + encodeURIComponent(id) + "&action_type=eq.outgoing_email&select=*");
    const row = Array.isArray(found) ? found[0] : null;
    if (!row) return json({ error: "Approval request not found." }, 404);
    if (row.status !== "pending") return json({ error: "This email is no longer pending approval." }, 409);
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return json({ error: "This approval request has expired. Create a new draft." }, 410);
    const original = row.payload?.email || {};
    const originalHash = String(row.payload?.payload_sha256 || "");
    const actualHash = await sha256(JSON.stringify({ to: original.to, subject: original.subject, body: original.body }));
    if (!originalHash || originalHash !== actualHash) return json({ error: "The saved email has changed. A fresh approval is required." }, 409);

    if (input.action === "deny") {
      const updated = await db("approval_requests?id=eq." + encodeURIComponent(id) + "&status=eq.pending", "PATCH", {
        status: "rejected", reviewed_by: actor, reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        execution_result: { decision: "denied", payload_sha256: actualHash },
      });
      if (!Array.isArray(updated) || !updated.length) return json({ error: "This request was already actioned." }, 409);
      await audit(id, "denied", actor, actualHash);
      return json({ success: true, status: "rejected" });
    }
    if (input.action === "approve") {
      const claimed = await db("approval_requests?id=eq." + encodeURIComponent(id) + "&status=eq.pending", "PATCH", {
        status: "sending", reviewed_by: actor, reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        execution_result: { decision: "approved", payload_sha256: actualHash, approved_at: new Date().toISOString() },
      });
      if (!Array.isArray(claimed) || !claimed.length) return json({ error: "This request was already actioned." }, 409);
      try {
        const sent = await sendZoho(String(original.to), String(original.subject), String(original.body), "plaintext");
        await db("approval_requests?id=eq." + encodeURIComponent(id), "PATCH", {
          status: "sent", updated_at: new Date().toISOString(),
          execution_result: { decision: "approved_and_sent", payload_sha256: actualHash, provider: "zoho_mail", provider_message_id: sent.messageId, sent_to: original.to, sent_at: new Date().toISOString() },
        }, "return=minimal");
        await audit(id, "approved", actor, actualHash, { recipient: original.to });
        await audit(id, "sent", actor, actualHash, { provider: "zoho_mail", provider_message_id: sent.messageId });
        return json({ success: true, status: "sent", message: "Approved version sent through Zoho Mail." });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Email sending failed.";
        await db("approval_requests?id=eq." + encodeURIComponent(id), "PATCH", {
          status: "send_failed", updated_at: new Date().toISOString(),
          execution_result: { decision: "approved_but_not_sent", payload_sha256: actualHash, error: message },
        }, "return=minimal");
        await audit(id, "send_failed", actor, actualHash, { error: message });
        return json({ error: "Approval was recorded, but Zoho did not send the email: " + message, status: "send_failed" }, 502);
      }
    }
    return json({ error: "Unsupported approval action." }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Approval action failed." }, 400);
  }
});