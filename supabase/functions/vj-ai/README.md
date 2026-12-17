# VJCT AI Assistant — Gemini setup

The public `ai-chat.html` page calls the Supabase `vj-ai` Edge Function. The function uses Gemini as the primary model and OpenAI as a fallback.

## Production secrets

In Supabase Dashboard → Edge Functions → Secrets, add:

- `GEMINI_API_KEY` — API key from Google AI Studio. Keep this server-side; never add it to website JavaScript or GitHub.
- `GEMINI_CHAT_MODEL` — optional model override. Default: `gemini-3.8-flash`.
- `OPENAI_API_KEY` — optional fallback provider key already used by the existing assistant.

The Gemini key is not committed to this repository. New Edge Function secrets become available without another deployment.

## Request flow

Browser → Supabase `vj-ai` → Gemini → response. If Gemini is unavailable and `OPENAI_API_KEY` exists, the function falls back to OpenAI. Existing origin validation, publishable-key validation, input limits and rate limiting are retained.
