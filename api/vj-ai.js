/**
 * POST /api/vj-ai
 * Server-side AI handler for the VJ CloudTech assistant.
 * Requires XAI_API_KEY in the environment.
 */
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    res.status(500).json({
      error: 'AI service is not configured.',
      setup: 'Set XAI_API_KEY in the server environment and restart.'
    });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const messages = Array.isArray(body.messages) && body.messages.length
    ? body.messages
    : [{ role: 'user', content: body.message || '' }];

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
            content: 'You are the VJ CloudTech assistant. Be concise, helpful and professional. When appropriate, ask for an email address or WhatsApp number so the team can follow up.'
          },
          ...messages
        ]
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(502).json({ error: 'AI request failed', detail: errText });
      return;
    }

    const data = await response.json();
    const reply = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || '').trim()
      : 'No response generated.';

    res.status(200).json({ reply });
  } catch (error) {
    res.status(500).json({ error: 'AI request failed', detail: String(error.message || error) });
  }
};
