import { guard, body, openai, parseJSON, fail, clip, RESEARCH_MODEL } from './_lib.js';

function textAndCitations(resp) {
  let text = ''; const cites = [];
  for (const item of resp.output || []) {
    if (item.type !== 'message') continue;
    for (const part of item.content || []) {
      if (part.type === 'output_text') {
        text += part.text || '';
        for (const a of part.annotations || []) if (a.type === 'url_citation' && a.url) cites.push({ title: a.title || '', url: a.url });
      }
    }
  }
  return { text: text || resp.output_text || '', cites };
}

async function research(input, instructions) {
  const base = { model: RESEARCH_MODEL(), instructions, input };
  try { return await openai('responses', { ...base, tools: [{ type: 'web_search' }] }); }
  catch (e) {
    if (e.status === 400 && /web_search|tool/i.test(e.message)) return openai('responses', { ...base, tools: [{ type: 'web_search_preview' }] });
    throw e;
  }
}

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    const b = body(req); const p = b.person || {}; const c = b.conversation || {}; const me = b.me || {};
    if (!p.company && !p.website) return res.status(200).json({ research: { found: false, note: 'No company on the card or in the note.' } });
    const instructions = [
      'You research a company so a professional can write a relevant follow-up after meeting someone from it at ' + (me.event || 'an event') + '.',
      'Use web search. Be accurate: only include facts you found in sources, and prefer the company website, LinkedIn company page, reputable news and official registries. If you cannot confirm this is the right company, set found to false.',
      'Research the company only, not the person\'s private life.',
      'Return one JSON object only, no prose: {"found":true|false,"one_liner":"what they do, 1 sentence","industry":"","size":"approx. employees, with source if known, else empty","hq":"city, country","website":"","recent_news":[{"headline":"","date":"YYYY-MM or YYYY-MM-DD","url":""}],"relevance":"one sentence: why this matters for the user, given what they do and the conversation","talking_point":"one specific, verifiable fact the user could reference in a follow-up, or empty"}',
      'recent_news: at most 3 items from the last 12 months, newest first. Empty array if none.'
    ].join('\n');
    const input = 'Company: ' + clip(p.company, 200) + '\nWebsite: ' + clip(p.website, 200) + '\nEmail domain: ' + clip(String(p.email || '').split('@')[1] || '', 100) + '\nCountry: ' + clip(p.country, 50) + '\nPerson\'s role (context only): ' + clip(p.title, 200) +
      '\n\nThe user: ' + clip([me.name, me.role, me.company].filter(Boolean).join(', '), 300) + '. What the user does: ' + clip(me.oneLiner, 300) + '\nConversation summary: ' + clip(c.summary, 600) + '\nTheir words: ' + clip(c.their_words, 300);
    const resp = await research(input, instructions);
    const { text, cites } = textAndCitations(resp);
    const r = parseJSON(text);
    const seen = new Set(); const sources = [];
    for (const s of [...cites, ...(r.recent_news || []).filter(n => n.url).map(n => ({ title: n.headline, url: n.url }))]) {
      const key = String(s.url).split('#')[0]; if (!seen.has(key) && /^https?:\/\//.test(key)) { seen.add(key); sources.push({ title: s.title, url: key }); }
    }
    res.status(200).json({ research: {
      found: r.found !== false && !!r.one_liner,
      one_liner: String(r.one_liner || ''), industry: String(r.industry || ''), size: String(r.size || ''), hq: String(r.hq || ''), website: String(r.website || p.website || ''),
      recent_news: (Array.isArray(r.recent_news) ? r.recent_news : []).slice(0, 3).map(n => ({ headline: String(n.headline || ''), date: String(n.date || ''), url: /^https?:\/\//.test(n.url || '') ? n.url : '' })).filter(n => n.headline),
      relevance: String(r.relevance || ''), talking_point: String(r.talking_point || ''), sources: sources.slice(0, 6)
    } });
  } catch (e) { fail(res, e); }
}
