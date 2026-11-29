import { guard, body, openai, chatJSON, fail, clip, TRANSCRIBE_MODEL, PERSONAL_DOMAINS } from './_lib.js';

const EXT = { 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a', 'audio/aac': 'aac', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'video/mp4': 'mp4', 'video/webm': 'webm' };

async function transcribe(b64, mime, event) {
  const type = String(mime || 'audio/webm').split(';')[0];
  const fd = new FormData();
  fd.append('file', new Blob([Buffer.from(b64, 'base64')], { type }), 'note.' + (EXT[type] || 'webm'));
  fd.append('model', TRANSCRIBE_MODEL());
  fd.append('prompt', 'A short note recorded right after a business conversation at ' + (event || 'a tech event') + ' in the Gulf. Names may be Arabic, Indian or Western; company names and job titles are common.');
  const j = await openai('audio/transcriptions', fd, { form: true });
  return j.text || '';
}

async function cardPageText(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i.test(u.hostname) || /linkedin\.com$/i.test(u.hostname)) return '';
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(u, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 Keeper/1.0', Accept: 'text/html,text/vcard,*/*' } });
    clearTimeout(t);
    if (!r.ok) return '';
    const raw = (await r.text()).slice(0, 300000);
    if (/^BEGIN:VCARD/i.test(raw.trim())) return raw.slice(0, 3000);
    const meta = [...raw.matchAll(/<meta[^>]+(?:name|property)=["'](?:og:title|og:description|description)["'][^>]*content=["']([^"']+)/gi)].map(m => m[1]).join(' | ');
    const text = raw.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    return (meta + '\n' + text).slice(0, 3000);
  } catch { return ''; }
}

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    const b = body(req); const me = b.me || {};
    const images = (Array.isArray(b.images) ? b.images : []).filter(s => typeof s === 'string' && s.startsWith('data:image/')).slice(0, 2);
    const transcript = b.audio ? await transcribe(b.audio, b.audioMime, me.event) : '';
    const note = clip(b.note, 3000);
    const qr = (Array.isArray(b.qr) ? b.qr : []).slice(0, 3).map(q => ({ kind: String(q.kind || ''), raw: clip(q.raw, 2000) }));
    for (const q of qr) if (q.kind === 'url') q.page = await cardPageText(q.raw);
    const known = b.known && typeof b.known === 'object' ? Object.fromEntries(Object.entries(b.known).filter(([, v]) => typeof v === 'string' && v).map(([k, v]) => [k, clip(v, 200)])) : null;
    if (!images.length && !transcript && !note && !qr.length) return res.status(400).json({ error: 'Nothing to read: add a card photo, a voice note or a typed note.' });

    const system = [
      'You turn a business card photo and a quick voice note into a clean lead record for ' + (me.name || 'the user') + (me.company ? ' of ' + me.company : '') + (me.oneLiner ? ' (' + me.oneLiner + ')' : '') + ', who met this person at ' + (me.event || 'an event') + '.',
      'Return one JSON object only. Rules:',
      '- The card is the source of truth for spelling of names, emails, phone numbers and company. The voice note is the source of truth for context. If the card has an Arabic side, put the Arabic name in name_ar.',
      '- Never invent anything. Unknown = "". Do not guess emails or phone numbers.',
      '- phone: international format with + and country code when the card or note makes the country clear.',
      '- website: from the card; else from the email domain unless it is a personal domain (' + PERSONAL_DOMAINS.join(', ') + ').',
      '- country: where the person works: UAE, KSA, Qatar, Bahrain, Kuwait, Oman or Other.',
      '- summary: 1-2 plain sentences of what was discussed. their_words: their problem or goal as close to verbatim as the note allows.',
      '- i_promised: what the user promised to send or do. they_promised: what the other person promised. next_step: the agreed next step.',
      '- suggestion.temperature: hot = a clear need, some timing and access to the decision; warm = real interest; cool = courtesy or general networking. suggestion.type: buyer, partner, investor, talent or other. suggestion.reason: one short line.',
      '- QR data: a vCard or MECARD is authoritative for name, email and phone. A digital business card page (Blinq, Popl, HiHello and similar) may hold the contact details. A LinkedIn URL goes in linkedin. GITEX badge QR codes usually hold only an ID: read the printed badge text (name, company, country, badge category) instead.',
      '- Known details were confirmed by the user earlier: keep them unless the card clearly shows a correction. Focus on filling the conversation fields from the new note.',
      '- language: "ar" if the note asks for Arabic messages, else "' + (me.language === 'ar' ? 'ar' : 'en') + '".',
      'JSON shape: {"person":{"name","name_ar","title","company","email","phone","linkedin","website","city","country"},"conversation":{"summary","their_words","i_promised","they_promised","next_step","where_met"},"suggestion":{"temperature","type","reason"},"language"}'
    ].join('\n');
    const content = [{ type: 'text', text: 'Voice note transcript:\n' + (transcript || '(none)') + '\n\nTyped note:\n' + (note || '(none)') + '\n\nToday: ' + clip(b.today, 10) + (images.length ? '\n\nCard or badge photo(s) attached.' : '') + (qr.length ? '\n\nQR codes read from the photos:\n' + qr.map(q => '- ' + q.kind + ': ' + q.raw + (q.page ? '\n  Page text: ' + q.page : '')).join('\n') : '') + (known ? '\n\nKnown details: ' + JSON.stringify(known) : '') }];
    for (const url of images) content.push({ type: 'image_url', image_url: { url, detail: 'high' } });
    const out = await chatJSON(system, content, { temperature: 0.1 });

    const p = out.person || {}, c = out.conversation || {}, s = out.suggestion || {};
    const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, typeof o[k] === 'string' ? o[k].trim() : '']));
    res.status(200).json({
      transcript,
      person: pick(p, ['name', 'name_ar', 'title', 'company', 'email', 'phone', 'linkedin', 'website', 'city', 'country']),
      conversation: pick(c, ['summary', 'their_words', 'i_promised', 'they_promised', 'next_step', 'where_met']),
      suggestion: { temperature: ['hot', 'warm', 'cool'].includes(s.temperature) ? s.temperature : 'warm', type: ['buyer', 'partner', 'investor', 'talent', 'other'].includes(s.type) ? s.type : 'other', reason: String(s.reason || '') },
      language: out.language === 'ar' ? 'ar' : 'en'
    });
  } catch (e) { fail(res, e); }
}
