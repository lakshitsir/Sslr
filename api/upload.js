const MAX = 20 * 1024 * 1024;

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${method}`,
    body instanceof FormData ? { method: 'POST', body }
      : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.description), { retry: j.parameters?.retry_after });
  return j.result;
}

function send(buf, name, caption, silent) {
  const f = new FormData();
  f.append('chat_id', process.env.CHAT_ID);
  f.append('caption', caption);
  f.append('disable_content_type_detection', 'true');
  if (silent) f.append('disable_notification', 'true');
  f.append('document', new Blob([buf]), name);
  return tg('sendDocument', f);
}

module.exports = async (req, res) => {
  try {
    const { BOT_TOKEN, CHAT_ID, UPLOAD_KEY } = process.env;
    if (!BOT_TOKEN || !CHAT_ID || !UPLOAD_KEY) return res.status(500).json({ error: 'Server is not configured' });
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    if (decodeURIComponent(req.headers['x-key'] || '') !== UPLOAD_KEY) return res.status(401).json({ error: 'Incorrect password' });

    const q = req.query;
    const name = String(q.name || 'screenshot.png').slice(-100);
    const caption = String(q.cap || "").slice(0, 200);

    if (q.mode === 'join') {
      const { parts } = req.body;
      if (!Array.isArray(parts) || !parts.length || parts.length > 7) throw new Error('Bad parts');
      const bufs = await Promise.all(parts.map(async p => {
        const info = await tg('getFile', { file_id: p.file });
        const r = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${info.file_path}`);
        if (!r.ok) throw new Error('Part failed');
        return Buffer.from(await r.arrayBuffer());
      }));
      const whole = Buffer.concat(bufs);
      if (whole.length > MAX) throw new Error('File too large');
      await send(whole, name, caption);
      await Promise.allSettled(parts.map(p => tg('deleteMessage', { chat_id: CHAT_ID, message_id: p.msg })));
      return res.json({ ok: true });
    }

    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new Error('Empty file');
    if (q.mode === 'part') {
      const m = await send(req.body, 'part.bin', 'uploading...', true);
      return res.json({ file: m.document.file_id, msg: m.message_id });
    }
    await send(req.body, name, caption);
    res.json({ ok: true });
  } catch (e) {
    res.status(e.retry ? 429 : 500).json({ error: 'Upload failed, please retry', retry: e.retry });
  }
};
