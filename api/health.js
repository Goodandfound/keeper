export default function handler(req, res) {
  const need = process.env.APP_PASSCODE;
  if (need && req.headers['x-app-passcode'] !== need) return res.status(401).json({ error: 'Wrong or missing app passcode' });
  if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error: 'OPENAI_API_KEY is not set in this Vercel project' });
  res.status(200).json({ ok: true });
}
