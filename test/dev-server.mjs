// Local test server: serves public/ and runs the real /api handlers with OpenAI mocked.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.OPENAI_API_KEY = 'test'; process.env.APP_PASSCODE = 'gitex';
export const calls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  if (!String(url).startsWith('https://api.openai.com/')) return realFetch(url, opts);
  const p = String(url).replace('https://api.openai.com/v1/', '');
  const body = opts.body instanceof FormData ? Object.fromEntries([...opts.body.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '[file ' + v.type + ' ' + v.size + 'b]'])) : JSON.parse(opts.body);
  calls.push({ p, body });
  const ok = j => new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } });
  await new Promise(r => setTimeout(r, 150));
  if (p === 'audio/transcriptions') return ok({ text: 'Sara Al Mansoori, CTO at Falcon Pay in Dubai. Met at the cyber hall after the panel. She said our SOC drowns in alerts and they need to fix it before Q2. I promised our triage checklist tonight. She will intro their CISO. Hot. Prefers WhatsApp.' });
  if (p === 'chat/completions') {
    const sys = body.messages[0].content;
    if (sys.includes('clean lead record')) return ok({ choices: [{ message: { content: JSON.stringify({ person: { name: 'Sara Al Mansoori', name_ar: 'سارة المنصوري', title: 'Chief Technology Officer', company: 'Falcon Pay', email: 'sara@falconpay.ae', phone: '+971 50 123 4567', linkedin: '', website: 'falconpay.ae', city: 'Dubai', country: 'UAE' }, conversation: { summary: 'Discussed alert fatigue in their security operations centre and plans to fix it before Q2.', their_words: 'our SOC drowns in alerts', i_promised: 'Send our triage checklist tonight', they_promised: 'Introduce their CISO', next_step: 'Call with CISO next week', where_met: 'Cyber hall, after the panel' }, suggestion: { temperature: 'hot', type: 'buyer', reason: 'Named problem, Q2 deadline, CTO with budget.' }, language: 'en' }) } }] });
    if (sys.includes('three follow-up messages')) return ok({ choices: [{ message: { content: JSON.stringify({ quick: 'Hi Sara, Omar from the cyber hall. You said your SOC drowns in alerts. Here is the triage checklist I promised: [link]', considered: 'Hi Sara, great talking after the panel. "Our SOC drowns in alerts" stuck with me. Here is the checklist: [link]. With your new Riyadh office coming online, worth 20 minutes before Q2? https://cal.com/omar', formal_subject: 'Triage checklist for Falcon Pay', formal_body: 'Hi Sara,\n\nThanks for the conversation in the cyber hall.\n\nOur profile: https://goodandfound.com/deck\n\nWould 20 minutes next week work? https://cal.com/omar\n\nOmar Haddad\nFounder\nGood&Found' }) } }] });
    if (sys.includes('You edit a follow-up')) return ok({ choices: [{ message: { content: JSON.stringify({ text: 'Hi Sara, here is the triage checklist I promised: [link]', subject: '' }) } }] });
  }
  if (p === 'responses') return ok({ output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: '```json\n' + JSON.stringify({ found: true, one_liner: 'Falcon Pay is a Dubai-based payments company for SMEs.', industry: 'Fintech', size: 'about 200 employees', hq: 'Dubai, UAE', website: 'falconpay.ae', recent_news: [{ headline: 'Falcon Pay opens Riyadh office', date: '2026-10', url: 'https://example.com/news/falcon-riyadh' }], relevance: 'A growing regulated fintech with a stated SOC problem fits your security offer.', talking_point: 'New Riyadh office opened in October 2026.' }) + '\n```', annotations: [{ type: 'url_citation', url: 'https://falconpay.ae/about', title: 'About Falcon Pay' }] }] }] });
  return new Response(JSON.stringify({ error: { message: 'unmocked ' + p } }), { status: 500 });
};
const handlers = {};
for (const n of ['health', 'extract', 'enrich', 'draft']) handlers[n] = (await import(path.join(root, 'api', n + '.js'))).default;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) {
    const name = u.pathname.slice(5); let raw = '';
    for await (const ch of req) raw += ch;
    req.body = raw ? JSON.parse(raw) : {};
    res.status = c => { res.statusCode = c; return res; };
    res.json = o => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    if (!handlers[name]) return res.status(404).json({ error: 'no route' });
    return handlers[name](req, res);
  }
  const f = path.join(root, 'public', u.pathname === '/' ? 'index.html' : u.pathname);
  if (!fs.existsSync(f)) { res.statusCode = 404; return res.end('nf'); }
  res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
});
if (process.argv[2] === 'serve') server.listen(8787, () => console.log('on 8787'));
