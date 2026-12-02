/**
 * POST /api/vj-ai
 * Uses xAI Grok (OpenAI-compatible API).
 * Requires XAI_API_KEY in environment.
 */
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    res.status(500).json({
      error: 'XAI_API_KEY is not configured.',
      setup: 'Set XAI_API_KEY in your server environment (for local/Vercel, add it to .env or project env vars and restart).'
    });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const messages = Array.isArray(body.messages) && body.messages.length
    ? body.messages
    : [{ role: 'user', content: body.message || '' }];

  // Allow optional model override from client (defaults to a strong, cost-effective Grok model)
  const model = body.model || process.env.XAI_MODEL || 'grok-4.3';

  try {
    const response = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          {
            role: 'system',
            content: 'You are VJ CloudTech assistant. Be concise, helpful, professional, and ask for email or WhatsApp when needed so the team can follow up.'
          },
          ...messages
        ]
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(502).json({ error: 'AI provider request failed', detail: errText });
      return;
    }

    const data = await response.json();
    const reply = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || '').trim()
      : 'No response generated.';

    res.status(200).json({ reply, model });
  } catch (error) {
    res.status(500).json({ error: 'AI request failed', detail: String(error.message || error) });
  }
};
