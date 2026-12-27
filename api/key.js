module.exports = (req, res) => {
  const { BOT_TOKEN, CHAT_ID, UPLOAD_KEY } = process.env;
  res.setHeader('cache-control', 'no-store');
  if (!BOT_TOKEN || !CHAT_ID || !UPLOAD_KEY) return res.status(500).json({ error: 'Server is not configured' });
  if (decodeURIComponent(req.headers['x-key'] || '') !== UPLOAD_KEY) return res.status(401).json({ error: 'Incorrect password' });
  res.json({ ok: true });
};
