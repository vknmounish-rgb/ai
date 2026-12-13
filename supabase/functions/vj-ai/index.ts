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
async function consumeLimit(req: Request, scope: string, maxHits: number, seconds: number) {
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
    body: JSON.stringify({
      p_scope: scope,
      p_key_hash: keyHash,
      p_max_hits: maxHits,
      p_window_seconds: seconds
    })
  });
  if (!result.ok) throw new Error("Rate limiter unavailable");
  return await result.json() === true;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return response({ error: "Origin not allowed" }, 403, null);
  if (req.method === "OPTIONS") return response({ ok: true }, 200, origin);
  if (!hasValidPublicKey(req)) return response({ error: "Unauthorized" }, 401, origin);
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405, origin);

  const length = Number(req.headers.get("content-length") || "0");
  if (length > 12_000) return response({ error: "Request too large" }, 413, origin);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 12_000) return response({ error: "Request too large" }, 413, origin);
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Invalid request" }, 400, origin);
  } catch {
    return response({ error: "Invalid request" }, 400, origin);
  }

  const messages = body.messages;
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12) {
    return response({ error: "Invalid conversation" }, 400, origin);
  }
  const safeMessages: Array<{ role: "user" | "assistant"; content: string }> = [];
  let totalChars = 0;
  for (const item of messages) {
    if (!item || (item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string") {
      return response({ error: "Invalid conversation" }, 400, origin);
    }
    const content = item.content.trim();
    if (!content || content.length > 2_000) return response({ error: "Message is too long or empty" }, 400, origin);
    totalChars += content.length;
    safeMessages.push({ role: item.role, content });
  }
  if (totalChars > 8_000 || safeMessages[safeMessages.length - 1].role !== "user") {
    return response({ error: "Invalid conversation" }, 400, origin);
  }

  try {
    const allowed = await consumeLimit(req, "vj-ai", 20, 600);
    if (!allowed) return response({ error: "Too many requests. Please wait a few minutes." }, 429, origin);
  } catch {
    return response({ error: "Service temporarily unavailable" }, 503, origin);
  }

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return response({ error: "AI service is not configured yet" }, 503, origin);

  try {
    const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.4,
        max_tokens: 500,
        messages: [
          { role: "system", content: "You are the VJ CloudTech assistant. Answer accurately and concisely about SAP, cloud, integration, IT and company services. Do not claim a booking, quote, email or action has been completed. Ask the visitor to contact vjcloudtech@vjct.co.uk for formal proposals." },
          ...safeMessages
        ]
      })
    });
    if (!upstream.ok) return response({ error: "AI service is temporarily unavailable" }, 502, origin);
    const data = await upstream.json();
    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) return response({ error: "No reply was generated" }, 502, origin);
    return response({ reply: reply.trim() }, 200, origin);
  } catch {
    return response({ error: "AI service is temporarily unavailable" }, 502, origin);
  }
});
