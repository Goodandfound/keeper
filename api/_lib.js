// Shared helpers. Files starting with "_" are not exposed as routes on Vercel.
// Nothing is stored: each request is processed and the result returned to the phone.

export const MODEL = () => process.env.OPENAI_MODEL || 'gpt-4.1-mini';
export const RESEARCH_MODEL = () => process.env.OPENAI_RESEARCH_MODEL || process.env.OPENAI_MODEL || 'gpt-4.1-mini';
export const TRANSCRIBE_MODEL = () => process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-mini-transcribe';

export function guard(req, res, { method = 'POST' } = {}) {
  if (req.method !== method) { res.status(405).json({ error: 'Method not allowed' }); return false; }
  const need = process.env.APP_PASSCODE;
  if (need && req.headers['x-app-passcode'] !== need) { res.status(401).json({ error: 'Wrong or missing app passcode' }); return false; }
  if (!process.env.OPENAI_API_KEY) { res.status(500).json({ error: 'OPENAI_API_KEY is not set in this Vercel project' }); return false; }
  return true;
}

export function body(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  return req.body;
}

export async function openai(path, payload, { form = false } = {}) {
  const r = await fetch('https://api.openai.com/v1/' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY, ...(form ? {} : { 'Content-Type': 'application/json' }) },
    body: form ? payload : JSON.stringify(payload)
  });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { raw: text }; }
  if (!r.ok) { const e = new Error((j.error && j.error.message) || ('OpenAI error ' + r.status)); e.status = r.status; throw e; }
  return j;
}

export function parseJSON(text) {
  try { return JSON.parse(text); } catch {}
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  throw new Error('The AI reply was not valid JSON');
}

export async function chatJSON(system, userContent, { temperature = 0.3 } = {}) {
  const j = await openai('chat/completions', {
    model: MODEL(), temperature, response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: system }, { role: 'user', content: userContent }]
  });
  return parseJSON(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
}

export function fail(res, e) {
  const status = e.status === 401 ? 502 : (e.status && e.status < 500 ? 400 : 500);
  res.status(status).json({ error: e.status === 401 ? 'Your OpenAI key was rejected. Check OPENAI_API_KEY in Vercel.' : String(e.message || e) });
}

export const clip = (s, n = 4000) => String(s == null ? '' : s).slice(0, n);
export const PERSONAL_DOMAINS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'live.com', 'me.com', 'proton.me', 'protonmail.com'];
