import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ALLOWED_ORIGINS = new Set([
  "https://vjct.co.uk",
  "https://www.vjct.co.uk",
  "http://localhost:3000"
]);
const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const jsonHeaders = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function hasValidPublicKey(req: Request) {
  const configured = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (!configured) return false;
  try {
    const keys = JSON.parse(configured);
    return typeof keys.default === "string" && req.headers.get("apikey") === keys.default;
  } catch {
    return false;
  }
}
const encoder = new TextEncoder();

function response(body: unknown, status: number, origin: string | null) {
  const headers = new Headers({ ...corsHeaders, ...jsonHeaders });
  if (origin && ALLOWED_ORIGINS.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
  return new Response(JSON.stringify(body), { status, headers });
}
function getClientIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for");
  const real = req.headers.get("x-real-ip");
  return (forwarded?.split(",")[0]?.trim() || real || "unknown").slice(0, 100);
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function consumeLimit(req: Request) {
  const url = Deno.env.get("SUPABASE_URL");
  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  let serviceKey = legacyKey;
  let opaqueSecret = false;
  if (secretKeys) {
    try {
      const configured = JSON.parse(secretKeys).default;
      if (typeof configured === "string" && configured) {
        serviceKey = configured;
        opaqueSecret = configured.startsWith("sb_secret_");
      }
    } catch { /* fall back to the legacy server key */ }
  }
  if (!url || !serviceKey) throw new Error("Rate limiter is not configured");
  const keyHash = await sha256(`${serviceKey}:${getClientIp(req)}`);
  const requestHeaders: Record<string, string> = {
    "apikey": serviceKey,
    "Content-Type": "application/json"
  };
  if (!opaqueSecret) requestHeaders["Authorization"] = `Bearer ${serviceKey}`;
  const result = await fetch(`${url}/rest/v1/rpc/consume_api_rate_limit`, {
    method: "POST",
    headers: requestHeaders,
    body: JSON.stringify({ p_scope: "notify-lead", p_key_hash: keyHash, p_max_hits: 5, p_window_seconds: 900 })
  });
  if (!result.ok) throw new Error("Rate limiter unavailable");
  return await result.json() === true;
}
function clean(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max);
}
function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 254;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return response({ error: "Origin not allowed" }, 403, null);
  if (req.method === "OPTIONS") return response({ ok: true }, 200, origin);
  if (!hasValidPublicKey(req)) return response({ error: "Unauthorized" }, 401, origin);
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405, origin);

  const length = Number(req.headers.get("content-length") || "0");
  if (length > 8_000) return response({ error: "Request too large" }, 413, origin);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 8_000) return response({ error: "Request too large" }, 413, origin);
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Invalid request" }, 400, origin);
  } catch {
    return response({ error: "Invalid request" }, 400, origin);
  }

  if (clean(body.website, 200)) return response({ ok: true }, 200, origin);
  const name = clean(body.name, 100);
  const email = clean(body.email, 254);
  const company = clean(body.company, 120);
  const phone = clean(body.phone, 40);
  const message = clean(body.message, 3_000);
  if (name.length < 2 || !validEmail(email) || message.length < 10) {
    return response({ error: "Please check your name, email and message." }, 400, origin);
  }

  try {
    const allowed = await consumeLimit(req);
    if (!allowed) return response({ error: "Too many requests. Please try again later." }, 429, origin);
  } catch {
    return response({ error: "Service temporarily unavailable. Please try again." }, 503, origin);
  }

  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  const to = Deno.env.get("NOTIFICATION_TO") || "vjcloudtech@vjct.co.uk";
  if (!resendKey || !from) return response({ error: "Contact email is not configured yet." }, 503, origin);

  const textBody = [
    "New VJ CloudTech website enquiry",
    "",
    `Name: ${name}`,
    `Email: ${email}`,
    `Company: ${company || "Not provided"}`,
    `Phone: ${phone || "Not provided"}`,
    "",
    "Message:",
    message
  ].join("\n");

  try {
    const upstream = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject: `Website enquiry from ${name}`,
        text: textBody
      })
    });
    if (!upstream.ok) return response({ error: "We could not send your request. Please email vjcloudtech@vjct.co.uk directly." }, 502, origin);
    const result = await upstream.json();
    if (!result?.id) return response({ error: "We could not confirm delivery. Please try again." }, 502, origin);
    return response({ ok: true }, 200, origin);
  } catch {
    return response({ error: "We could not send your request. Please try again." }, 502, origin);
  }
});
