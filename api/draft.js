import { guard, body, chatJSON, fail, clip } from './_lib.js';

const ASK = {
  buyer: 'a short call (20 minutes), offering a booking link if one is given, else asking for two times that suit them',
  partner: 'a 30-minute call to find one or two shared customers or accounts',
  investor: 'answer the question they asked, then offer a short follow-up call or to add them to a monthly update',
  talent: 'a relaxed coffee or call in the coming weeks, no pressure',
  other: 'nothing, or a light offer to help; give before asking'
};

function context(lead, me) {
  const p = lead.person || {}, c = lead.conversation || {}, r = lead.research || {};
  return [
    'Sender: ' + [me.name, me.role, me.company].filter(Boolean).join(', ') + (me.oneLiner ? '. What we do: ' + me.oneLiner : ''),
    'Deck / company profile link: ' + (me.deckUrl || '(none)') + '. Booking link: ' + (me.calendarUrl || '(none)') + '. Event: ' + (me.event || ''),
    'Recipient: ' + [p.name, p.title, p.company].filter(Boolean).join(', ') + (p.country ? ' (' + p.country + ')' : ''),
    'Where we met: ' + (c.where_met || me.event || ''),
    'Conversation: ' + (c.summary || ''), 'Their words: ' + (c.their_words || ''),
    'I promised: ' + (c.i_promised || '(nothing)'), 'They promised: ' + (c.they_promised || '(nothing)'), 'Next step: ' + (c.next_step || ''),
    'Temperature: ' + (lead.temperature || 'warm') + '. Relationship: ' + (lead.type || 'other') + '. The one ask: ' + (ASK[lead.type] || ASK.other),
    r.found ? 'Company research: ' + [r.one_liner, r.talking_point ? 'Talking point: ' + r.talking_point : '', r.relevance ? 'Relevance: ' + r.relevance : ''].filter(Boolean).join(' ') : 'Company research: none found. Do not mention the company beyond what is above.',
    'Raw note (for extra detail): ' + clip(lead.transcript || lead.note, 1500)
  ].map(s => clip(s, 1600)).join('\n');
}

const RULES = [
  'Write as the sender, first person, like a real person texting or emailing someone they just met. Warm, specific, plain.',
  'Never invent facts, numbers, clients or promises. Use only the context.',
  'Where the promised asset goes, write [link] unless the promise is clearly the deck or company profile and a deck link is given; then use that link.',
  'Never write: "just following up", "circling back", "hope this finds you well", "I wanted to reach out", "synergies", "touch base". No emojis. No hashtags.',
  'Gulf context: respectful and direct. If the recipient\'s name is Arabic, the first name with "Hi" is fine in English; in Arabic use a polite greeting.'
].join('\n');

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    const b = body(req); const lead = b.lead || {}; const me = b.me || {};
    const lang = lead.language === 'ar' ? 'Arabic' : 'English';
    if (b.mode === 'tweak') {
      const sys = 'You edit a follow-up message. Apply the instruction and keep every fact, link and the ask. Return JSON {"text":"...","subject":"..."} (subject only matters for email; keep it if unchanged).\n' + RULES +
        '\nInstruction meanings: Shorter = cut by about 40%. Warmer = more personal, still professional. More formal = email-appropriate, no contractions. Arabic = translate to natural Gulf business Arabic (Modern Standard, not dialect). English = translate to English.';
      const out = await chatJSON(sys, 'Instruction: ' + clip(b.instruction, 40) + '\nMessage type: ' + clip(b.tier, 20) + '\nSubject: ' + clip(b.subject, 200) + '\nMessage:\n' + clip(b.text, 4000) + '\n\nContext:\n' + context(lead, me), { temperature: 0.4 });
      return res.status(200).json({ text: String(out.text || b.text || ''), subject: String(out.subject || b.subject || '') });
    }
    const sys = 'You write three follow-up messages after an event conversation, in ' + lang + '. Return JSON {"quick":"","considered":"","formal_subject":"","formal_body":""}.\n' + RULES + '\n' + [
      'quick: WhatsApp, at most 40 words. Where we met + their words in a few words + deliver the promise. No ask unless the next step is obvious.',
      'considered: WhatsApp or LinkedIn, at most 75 words. Open with their words, deliver the promise, use the talking point from the research if there is one (naturally, not "I saw that…"), and make the one ask.',
      'formal_subject: at most 8 words, specific to them, no "Following up".',
      'formal_body: email, at most 150 words, 3 short paragraphs: (1) where we met and what they said, (2) how the sender helps, tied to their words, with the deck/profile link if given, plus the promised item, (3) the one ask (with booking link if given). Sign off with the sender\'s name, role and company on separate lines.'
    ].join('\n');
    const out = await chatJSON(sys, context(lead, me), { temperature: 0.5 });
    res.status(200).json({ drafts: { quick: String(out.quick || ''), considered: String(out.considered || ''), formal_subject: String(out.formal_subject || ''), formal_body: String(out.formal_body || '') } });
  } catch (e) { fail(res, e); }
}
