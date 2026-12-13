// Legacy notification endpoint retired.
// The site no longer sends visitor/chat/contact payloads to this endpoint.
module.exports = async function handler(_req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(410).json({ error: 'This notification endpoint has been retired.' });
};
