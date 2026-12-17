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

const SYSTEM_PROMPT = "You are the VJ CloudTech assistant. Answer accurately, helpfully and concisely about VJ CloudTech Ltd, SAP, SuccessFactors, payroll, cloud, integration, IT and digital services. Be professional and clear for UK business visitors. Do not invent company credentials, customers, case studies, prices, delivery commitments or certifications. Do not claim a booking, quote, email or external action has been completed. If a visitor needs a formal proposal or human follow-up, direct them to vjcloudtech@vjct.co.uk.";

type ChatMessage = { role: "user" | "assistant"; content: string };

async function callGemini(messages: ChatMessage[], apiKey: string) {
  const model = Deno.env.get("GEMINI_CHAT_MODEL") || "gemini-3.8-flash";
  if (!/^[a-zA-Z0-9._-]{1,80}$/.test(model)) throw new Error("Invalid Gemini model configuration");
  const contents = messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }]
  }));
  const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    signal: AbortSignal.timeout(8500),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 650 }
    })
  });
  if (!upstream.ok) {
    const err = await upstream.json().catch(() => ({}));
    const message = String(err?.error?.message || "Gemini request failed").slice(0, 240);
    throw new Error(`Gemini HTTP ${upstream.status}: ${message}`);
  }
  const data = await upstream.json();
  const reply = (data?.candidates?.[0]?.content?.parts || [])
    .map((part: { text?: string }) => typeof part.text === "string" ? part.text : "")
    .join("")
    .trim();
  if (!reply) throw new Error("Gemini returned an empty response");
  return { reply, provider: "Gemini", model };
}

async function callOpenAI(messages: ChatMessage[], apiKey: string) {
  const model = Deno.env.get("VJCT_CHAT_MODEL") || "gpt-4o-mini";
  const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(8500),
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 650,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages.map((item) => ({ role: item.role, content: item.content }))]
    })
  });
  if (!upstream.ok) throw new Error(`OpenAI HTTP ${upstream.status}`);
  const data = await upstream.json();
  const reply = data?.choices?.[0]?.message?.content;
  if (typeof reply !== "string" || !reply.trim()) throw new Error("OpenAI returned an empty response");
  return { reply: reply.trim(), provider: "OpenAI", model };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return response({ error: "Origin not allowed" }, 403, null);
  if (req.method === "OPTIONS") return response({ ok: true }, 200, origin);
  if (!hasValidPublicKey(req)) return response({ error: "Unauthorized" }, 401, origin);
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405, origin);

  const length = Number(req.headers.get("content-length") || "0");
  if (length > 12000) return response({ error: "Request too large" }, 413, origin);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 12000) return response({ error: "Request too large" }, 413, origin);
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Invalid request" }, 400, origin);
  } catch {
    return response({ error: "Invalid request" }, 400, origin);
  }

  const messages = body.messages;
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12) {
    return response({ error: "Invalid conversation" }, 400, origin);
  }
  const safeMessages: ChatMessage[] = [];
  let totalChars = 0;
  for (const item of messages) {
    if (!item || (item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string") {
      return response({ error: "Invalid conversation" }, 400, origin);
    }
    const content = item.content.trim();
    if (!content || content.length > 2000) return response({ error: "Message is too long or empty" }, 400, origin);
    totalChars += content.length;
    safeMessages.push({ role: item.role, content });
  }
  if (totalChars > 8000 || safeMessages[safeMessages.length - 1].role !== "user") {
    return response({ error: "Invalid conversation" }, 400, origin);
  }

  try {
    const allowed = await consumeLimit(req, "vj-ai", 20, 600);
    if (!allowed) return response({ error: "Too many requests. Please wait a few minutes." }, 429, origin);
  } catch {
    return response({ error: "Service temporarily unavailable" }, 503, origin);
  }

  const geminiKey = Deno.env.get("GEMINI_API_KEY") || "";
  const openAIKey = Deno.env.get("OPENAI_API_KEY") || "";
  if (!geminiKey && !openAIKey) return response({ error: "AI service is not configured yet" }, 503, origin);

  try {
    let result: { reply: string; provider: string; model: string };
    if (geminiKey) {
      try {
        result = await callGemini(safeMessages, geminiKey);
      } catch (geminiError) {
        console.warn("VJ AI Gemini request failed; trying OpenAI fallback:", String(geminiError).slice(0, 180));
        if (!openAIKey) throw geminiError;
        result = await callOpenAI(safeMessages, openAIKey);
      }
    } else {
      result = await callOpenAI(safeMessages, openAIKey);
    }
    return response({ reply: result.reply, provider: result.provider, model: result.model }, 200, origin);
  } catch (providerError) {
    console.error("VJ AI providers failed:", String(providerError).slice(0, 240));
    return response({ error: "The AI assistant is temporarily unavailable. Please try again or email vjcloudtech@vjct.co.uk." }, 502, origin);
  }
});
