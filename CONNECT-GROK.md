# Connect VJ CloudTech chat to Grok

The assistant code already calls **xAI Grok**. You only need hosting that can run `/api/vj-ai` and an API key.

## 1. Get a Grok API key
1. Open https://console.x.ai
2. Create an API key
3. Copy it (you will paste it into Vercel)

## 2. Deploy the API on Vercel (required)
GitHub Pages alone cannot run `/api/vj-ai`.

1. Go to https://vercel.com and sign in with GitHub
2. **Add New Project** → import `vknmounish-rgb/ai`
3. Deploy the branch that has the Grok code (`feature/switch-ai-to-xai-grok` or `main` after merge)
4. Project → **Settings** → **Environment Variables**:
   - Name: `XAI_API_KEY`
   - Value: your key from console.x.ai
   - Environment: Production (and Preview if you want)
5. Redeploy

Your Grok endpoint will be:

```text
https://YOUR-PROJECT.vercel.app/api/vj-ai
```

## 3. Point the website at that endpoint

### Option A – whole site on Vercel (simplest)
Deploy the same repo to Vercel and use the Vercel URL (or attach `vjct.co.uk` as domain in Vercel). Then `/api/vj-ai` works automatically.

### Option B – keep site on GitHub Pages (`vjct.co.uk`)
On every page, **before** `main.js`, add:

```html
<script>
  window.VJ_AI_ENDPOINT = 'https://YOUR-PROJECT.vercel.app/api/vj-ai';
</script>
<script src="main.js"></script>
```

## 4. Test
1. Open the site
2. Open chat → Log in / Register if prompted
3. Send a message
4. You should get a live Grok reply (not only the local keyword fallback)

## Optional
- `XAI_MODEL` env var (default in code: `grok-4.3`)
