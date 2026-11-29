// Keeper by good&found: capture the conversation, not the contact.
// Data lives on this device (IndexedDB). Processing goes through this deployment's /api functions.

import { decodeQR, parseQR, readTable, FIELDS, guessMapping, rowToPerson, isSame } from '/gitex.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/* ---------- settings ---------- */
const DEFAULTS = { name: '', role: '', company: '', oneLiner: '', deckUrl: '', calendarUrl: '', event: 'GITEX Global 2026', country: 'UAE', language: 'en', passcode: '' };
function settings() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('nd.settings') || '{}') }; } catch { return { ...DEFAULTS }; } }
function saveSettingsObj(s) { try { localStorage.setItem('nd.settings', JSON.stringify(s)); } catch {} }

/* ---------- storage (IndexedDB) ---------- */
let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => { const r = indexedDB.open('keeper', 1); r.onupgradeneeded = () => r.result.createObjectStore('leads', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return dbp;
}
async function store(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction('leads', mode); const req = fn(t.objectStore('leads')); t.oncomplete = () => res(req && 'result' in req ? req.result : undefined); t.onerror = () => rej(t.error); });
}
const Leads = {
  all: () => store('readonly', s => s.getAll()),
  put: l => store('readwrite', s => s.put(l)),
  del: id => store('readwrite', s => s.delete(id)),
  clear: () => store('readwrite', s => s.clear())
};

/* ---------- dates: Gulf weekends ---------- */
const FRI_SAT = ['KSA', 'Qatar', 'Bahrain', 'Kuwait', 'Oman'];
const ymd = d => d.toISOString().slice(0, 10);
const today = () => { const d = new Date(); return ymd(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
function addWorkdays(from, n, country) {
  let d = parseYmd(from), added = 0;
  const weekend = x => { const w = x.getUTCDay(); return FRI_SAT.includes(country) ? (w === 5 || w === 6) : (w === 6 || w === 0); };
  while (added < n) { d = new Date(d.getTime() + 864e5); if (!weekend(d)) added++; }
  return ymd(d);
}
const fmtDay = s => s ? parseYmd(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';
const ago = t => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + 'h ago'; return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };

/* ---------- UI helpers ---------- */
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200); }
function download(name, text, type) {
  const blob = new Blob([text], { type }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }

/* ---------- views ---------- */
let state = { view: 'capture', filter: 'review', q: '', open: null, leads: [], tier: 'quick', busy: false };
function show(view) {
  state.view = view;
  for (const v of ['capture', 'leads', 'settings']) $('#v-' + v).hidden = v !== view;
  $$('.tabs button').forEach(b => { if (b.dataset.v === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (view === 'leads') renderList();
  window.scrollTo(0, 0);
}
$$('.tabs button').forEach(b => b.addEventListener('click', () => show(b.dataset.v)));

function setNet() {
  const n = $('#net');
  if (navigator.onLine) { n.textContent = ''; n.classList.remove('off'); }
  else { n.textContent = 'Offline: captures are saved and sent later'; n.classList.add('off'); }
}
addEventListener('online', () => { setNet(); processQueue(); });
addEventListener('offline', setNet);

/* ---------- capture ---------- */
const cap = { front: '', back: '', audio: null, audioMime: '', rec: null, secs: 0, timer: null, qrs: { front: null, back: null }, attachTo: null };
function renderQR() { const list = Object.values(cap.qrs).filter(Boolean); const el = $('#qr-info'); el.hidden = !list.length; el.innerHTML = list.map(q => '<div><b>QR read.</b> ' + esc(q.label) + '</div>').join(''); }
function compress(file, max = 1400, q = 0.78) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q)); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read that photo')); };
    img.src = url;
  });
}
for (const side of ['front', 'back']) {
  $('#in-' + side).addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try { cap[side] = await compress(f); const box = $('#shot-' + side); const img = $('img', box); img.src = cap[side]; img.hidden = false; box.classList.add('has'); const shot = cap[side]; decodeQR(shot).then(raw => { if (cap[side] === shot) { cap.qrs[side] = parseQR(raw); renderQR(); } }); }
    catch (err) { toast(err.message); }
    e.target.value = ''; updateSave();
  });
}
function recLabel() {
  const l = $('#rec-label'), b = $('#rec');
  if (cap.rec) { b.setAttribute('aria-pressed', 'true'); l.textContent = 'Recording ' + Math.floor(cap.secs / 60) + ':' + String(cap.secs % 60).padStart(2, '0') + '. Tap to stop'; }
  else { b.setAttribute('aria-pressed', 'false'); l.textContent = cap.audio ? 'Voice note saved. Tap to record again' : 'Tap to record voice note'; }
}
async function toggleRec() {
  if (cap.rec) { cap.rec.stop(); return; }
  if (!navigator.mediaDevices || !window.MediaRecorder) { toast('This browser cannot record. Type the note instead.'); $('.typed').open = true; return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop()); clearInterval(cap.timer);
      const type = (rec.mimeType || mime || 'audio/webm').split(';')[0];
      cap.audio = new Blob(chunks, { type }); cap.audioMime = type; cap.rec = null;
      $('#rec-play').src = URL.createObjectURL(cap.audio); $('#rec-done').hidden = false;
      recLabel(); updateSave();
    };
    rec.start(250); cap.rec = rec; cap.secs = 0;
    cap.timer = setInterval(() => { cap.secs++; if (cap.secs >= 120) rec.stop(); recLabel(); }, 1000);
    recLabel();
  } catch { toast('Microphone blocked. Allow it in your browser settings, or type the note.'); $('.typed').open = true; }
}
$('#rec').addEventListener('click', toggleRec);
$('#rec-clear').addEventListener('click', () => { cap.audio = null; $('#rec-done').hidden = true; recLabel(); updateSave(); });
$('#note').addEventListener('input', updateSave);
function updateSave() { $('#save').disabled = !!cap.rec || !(cap.front || cap.back || cap.audio || $('#note').value.trim()); }
function resetCapture() {
  cap.front = cap.back = ''; cap.audio = null; cap.audioMime = '';
  for (const side of ['front', 'back']) { const box = $('#shot-' + side); $('img', box).hidden = true; $('img', box).removeAttribute('src'); box.classList.remove('has'); }
  $('#rec-done').hidden = true; $('#note').value = ''; $('.typed').open = false; cap.qrs = { front: null, back: null }; renderQR(); endAttach(); recLabel(); updateSave();
}
function startAttach(l) { cap.attachTo = l.id; const b = $('#attach-banner'); b.hidden = false; b.innerHTML = '<span>Adding context to <b>' + esc(l.person.name || 'this lead') + '</b></span><button type="button" id="attach-cancel">Cancel</button>'; $('#attach-cancel').onclick = () => { resetCapture(); }; $('#save').textContent = 'Add to ' + (l.person.name ? l.person.name.split(' ')[0] : 'lead'); }
function endAttach() { cap.attachTo = null; $('#attach-banner').hidden = true; $('#save').textContent = 'Save and next'; }
$('#save').addEventListener('click', async () => {
  const qr = Object.values(cap.qrs).filter(Boolean);
  if (cap.attachTo) {
    const l = (await Leads.all()).find(x => x.id === cap.attachTo);
    if (l) { l.images = [...(l.images || []), cap.front, cap.back].filter(Boolean).slice(-3); if (cap.audio) { l.audio = cap.audio; l.audioMime = cap.audioMime; } const n = $('#note').value.trim(); l.note = [l.note, n].filter(Boolean).join('\n'); l.qr = [...(l.qr || []), ...qr]; l.keepPerson = true; l.stage = 'queued'; l.errors = 0; l.drafts = null; l.edits = null; await Leads.put(l); }
    resetCapture(); toast('Added. Updating the lead.'); await refresh(); processQueue(); show('leads'); return;
  }
  const lead = { qr, source: 'capture', id: uid(), createdAt: Date.now(), stage: 'queued', images: [cap.front, cap.back].filter(Boolean), audio: cap.audio, audioMime: cap.audioMime, note: $('#note').value.trim(), person: {}, conversation: {}, research: null, suggestion: null, temperature: '', type: '', status: 'open', drafts: null, log: [], promiseDone: false, nextFollowUp: '', notes: '' };
  await Leads.put(lead);
  resetCapture(); toast('Saved. Ready for the next person.');
  await refresh(); processQueue();
});

/* ---------- processing queue ---------- */
const STAGE_TEXT = { queued: 'Waiting to upload', extracting: 'Reading card and note', extracted: 'Researching company', enriched: 'Drafting messages', ready: 'Ready' };
function blobToB64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); }); }
async function api(path, body) {
  const s = settings(); const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 75000);
  try {
    const r = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-app-passcode': s.passcode || '' }, body: JSON.stringify(body), signal: ctl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || ('Server error ' + r.status)); e.status = r.status; throw e; }
    return j;
  } finally { clearTimeout(t); }
}
const me = () => { const s = settings(); return { name: s.name, role: s.role, company: s.company, oneLiner: s.oneLiner, deckUrl: s.deckUrl, calendarUrl: s.calendarUrl, event: s.event, country: s.country, language: s.language }; };
async function processQueue() {
  if (state.busy || !navigator.onLine) return;
  state.busy = true;
  try {
    let leads = await Leads.all();
    for (const lead of leads.filter(l => l.stage !== 'ready' && !(l.errors >= 3)).sort((a, b) => a.createdAt - b.createdAt)) {
      try {
        if (lead.stage === 'queued') {
          lead.stage = 'extracting'; await Leads.put(lead); refreshQueue();
          const audio = lead.audio ? await blobToB64(lead.audio) : '';
          const r = await api('extract', { images: lead.images, audio, audioMime: lead.audioMime, note: lead.note, qr: (lead.qr || []).map(q => ({ kind: q.kind, raw: q.raw })), known: lead.keepPerson ? lead.person : null, me: me(), today: today() });
          const person = mergePerson(lead.keepPerson ? lead.person : {}, r.person || {}, lead.qr || []);
          const conversation = { ...(lead.conversation || {}) }; for (const [k, v] of Object.entries(r.conversation || {})) if (v) conversation[k] = v;
          Object.assign(lead, { person, conversation, suggestion: r.suggestion || lead.suggestion || null, transcript: r.transcript || '', language: r.language || settings().language, stage: 'extracted', error: '' });
          if (!lead.temperature && lead.suggestion) lead.temperature = ''; // human confirms
          await Leads.put(lead); refreshQueue();
        }
        if (lead.stage === 'extracted') {
          if (lead.person.company || lead.person.website) {
            try { lead.research = (await api('enrich', { person: lead.person, conversation: lead.conversation, me: me() })).research; }
            catch (e) { if (e.status === 401) throw e; lead.research = { found: false, error: e.message }; }
          } else lead.research = { found: false, note: 'No company on the card or in the note.' };
          lead.stage = 'enriched'; await Leads.put(lead); refreshQueue();
        }
        if (lead.stage === 'enriched') {
          lead.drafts = (await api('draft', { mode: 'all', lead: slim(lead), me: me() })).drafts;
          lead.stage = 'ready'; await Leads.put(lead);
        }
      } catch (e) {
        if (e.status === 401) { lead.stage = lead.stage === 'extracting' ? 'queued' : lead.stage; await Leads.put(lead); toast('Wrong or missing app passcode. Check Settings.'); break; }
        if (!navigator.onLine || e.name === 'AbortError' || e.name === 'TypeError') { if (lead.stage === 'extracting') lead.stage = 'queued'; await Leads.put(lead); break; }
        lead.errors = (lead.errors || 0) + 1; lead.error = e.message; if (lead.stage === 'extracting') lead.stage = 'queued';
        await Leads.put(lead);
      }
    }
  } finally { state.busy = false; await refresh(); }
}
function mergePerson(known, extracted, qrs) {
  const out = { ...extracted };
  for (const [k, v] of Object.entries(known || {})) if (v) out[k] = v;
  for (const q of qrs) for (const [k, v] of Object.entries(q.person || {})) { if (!v) continue; if (q.kind === 'vcard' && ['email', 'phone'].includes(k)) out[k] = v; else if (!out[k]) out[k] = v; }
  return out;
}
function slim(l) { return { person: l.person, conversation: l.conversation, research: l.research, temperature: l.temperature || (l.suggestion && l.suggestion.temperature) || 'warm', type: l.type || (l.suggestion && l.suggestion.type) || 'other', language: l.language, transcript: l.transcript, note: l.note }; }

/* ---------- list ---------- */
const isReview = l => l.stage !== 'ready' || !l.temperature;
const isDue = l => l.stage === 'ready' && l.temperature && ['open'].includes(l.status) && (!l.log.length || (l.nextFollowUp && l.nextFollowUp <= today()));
async function refresh() { state.leads = (await Leads.all()).sort((a, b) => b.createdAt - a.createdAt); refreshQueue(); if (state.view === 'leads') renderList(); if (state.open) renderDetail(); badge(); }
function badge() { const n = state.leads.filter(isDue).length; const b = $('#badge'); b.hidden = !n; b.textContent = n; }
function refreshQueue() {
  Leads.all().then(ls => {
    const pend = ls.filter(l => l.stage !== 'ready').sort((a, b) => a.createdAt - b.createdAt);
    $('#queue').innerHTML = pend.map(l => '<div class="qi">' + (l.errors >= 3 ? '<span class="err">Failed: ' + esc(l.error) + '</span>' : '<span class="spin"></span>' + esc((l.person && l.person.name) || 'New conversation') + ': ' + esc(STAGE_TEXT[l.stage] || '')) + '</div>').join('');
  });
}
function initials(p) { const n = (p && p.name) || '?'; return n.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase(); }
function tag(t) { return t ? '<span class="tag t-' + t + '">' + t[0].toUpperCase() + t.slice(1) + '</span>' : '<span class="tag t-none">Score</span>'; }
function renderStats() {
  const L = state.leads; const sent = L.filter(l => l.log.some(x => /message via/.test(x.what))).length;
  const tiles = [['To review', L.filter(isReview).length, false], ['Follow up today', L.filter(isDue).length, true], ['Hot leads', L.filter(l => l.temperature === 'hot').length, false], ['Followed up', sent + (L.length ? ' / ' + L.length : ''), false]];
  $('#stats').innerHTML = tiles.map(t => '<div class="stat' + (t[2] ? ' hl' : '') + '"><span>' + t[0] + '</span><b>' + esc(t[1]) + '</b></div>').join('');
  $('#ev-name').textContent = settings().event || 'Your event';
}
function renderList() {
  const L = state.leads; renderStats();
  $('#c-review').textContent = L.filter(isReview).length || ''; $('#c-due').textContent = L.filter(isDue).length || ''; $('#c-all').textContent = L.length || '';
  $$('#filters button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === state.filter));
  const q = state.q.toLowerCase();
  let rows = state.filter === 'review' ? L.filter(isReview) : state.filter === 'due' ? L.filter(isDue) : L;
  if (q) rows = rows.filter(l => ((l.person.name || '') + ' ' + (l.person.company || '')).toLowerCase().includes(q));
  const order = { hot: 0, warm: 1, cool: 2, '': 3 };
  if (state.filter !== 'all') rows = [...rows].sort((a, b) => (order[a.temperature || ''] - order[b.temperature || '']) || b.createdAt - a.createdAt);
  $('#list').innerHTML = rows.map(l => {
    const p = l.person || {};
    const sub = l.stage !== 'ready' ? (l.errors >= 3 ? 'Failed. Open to retry' : STAGE_TEXT[l.stage] + '…') : [p.title, p.company].filter(Boolean).join(', ') || 'Unknown company';
    const right = l.stage !== 'ready' ? (l.errors >= 3 ? '<span class="tag t-none">Retry</span>' : '<span class="spin"></span>') : (l.status !== 'open' ? '<span class="tag t-none">' + esc(STATUS[l.status]) + '</span>' : tag(l.temperature));
    return '<li><button class="li" data-id="' + esc(l.id) + '"><span class="av">' + esc(initials(p)) + '</span><span><b>' + esc(p.name || 'New conversation') + (l.source === 'import' && !l.audio && !l.note ? '<span class="src-tag">scan</span>' : '') + '</b><small>' + esc(sub) + ' · ' + esc(ago(l.createdAt)) + '</small></span>' + right + '</button></li>';
  }).join('');
  const empty = $('#empty');
  empty.hidden = rows.length > 0;
  empty.textContent = !L.length ? 'No conversations yet. Capture your first one: card photo plus a voice note.' : state.filter === 'review' ? 'All reviewed. Nice.' : state.filter === 'due' ? 'Nothing to send today.' : 'No matches.';
}
$('#filters').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.filter = b.dataset.f; renderList(); } });
$('#search').addEventListener('input', e => { state.q = e.target.value; renderList(); });
$('#list').addEventListener('click', e => { const b = e.target.closest('.li'); if (b) openLead(b.dataset.id); });

/* ---------- detail ---------- */
const STATUS = { open: 'Open', replied: 'Replied', meeting: 'Meeting booked', later: 'Not now', closed: 'Closed' };
const TYPES = { buyer: 'Buyer', partner: 'Partner', investor: 'Investor', talent: 'Talent', other: 'Other' };
const TIERS = { quick: ['Quick', 'WhatsApp, 2 lines'], considered: ['Considered', 'with a hook'], formal: ['Formal', 'email + deck'] };
function lead() { return state.leads.find(l => l.id === state.open); }
function openLead(id) { state.open = id; state.tier = 'quick'; const l = lead(); if (l && l.temperature === 'cool') state.tier = 'considered'; renderDetail(); $('#sheet').hidden = false; document.body.style.overflow = 'hidden'; $('#sheet').scrollTop = 0; }
function closeLead() { state.open = null; $('#sheet').hidden = true; document.body.style.overflow = ''; renderList(); }
addEventListener('keydown', e => { if (e.key === 'Escape' && state.open) closeLead(); });
async function save(l) { await Leads.put(l); const i = state.leads.findIndex(x => x.id === l.id); if (i > -1) state.leads[i] = l; badge(); }

function draftFor(l, tier) { if (!l.drafts) return ''; const d = l.drafts; return tier === 'formal' ? (d.formal_body || '') : (d[tier] || ''); }
function renderDetail() {
  const l = lead(); if (!l) { closeLead(); return; }
  const p = l.person || {}, c = l.conversation || {}, r = l.research, sug = l.suggestion || {};
  const ready = l.stage === 'ready';
  const head = '<div class="dhead"><div class="dnav"><button class="back" id="d-back" aria-label="Back to list">‹</button>' + (ready && l.temperature ? tag(l.temperature) : '') + '</div><div class="who"><span class="av">' + esc(initials(p)) + '</span><div><h1 id="d-name">' + esc(p.name || 'New conversation') + '</h1><p>' + esc([p.title, p.company].filter(Boolean).join(' · ')) + '</p></div></div>' + (ready ? '<div class="quick">' + [l.type ? TYPES[l.type] : '', p.country, l.source === 'import' ? 'From event app' : 'Captured ' + ago(l.createdAt), l.nextFollowUp && l.status === 'open' ? 'Next ' + fmtDay(l.nextFollowUp) : ''].filter(Boolean).map(x => '<span>' + esc(x) + '</span>').join('') + '</div>' : '') + '</div>';
  if (!ready) {
    $('#sheet').innerHTML = '<div class="in">' + head + '<div class="body"><div class="sec">' + (l.errors >= 3 ? '<p class="err">Processing failed: ' + esc(l.error) + '</p><button class="primary" id="d-retry">Try again</button>' : '<p><span class="spin" style="display:inline-block;vertical-align:middle"></span> ' + esc(STAGE_TEXT[l.stage]) + '…</p><p class="fine">You can keep capturing. This finishes in the background.</p>') + '</div>' + thumbs(l) + '<button class="danger" id="d-del" style="width:100%">Delete</button></div></div>';
    bindDetail(l); return;
  }
  const tier = state.tier;
  const text = l.edits && l.edits[tier] != null ? l.edits[tier] : draftFor(l, tier);
  const subject = l.edits && l.edits.subject != null ? l.edits.subject : ((l.drafts && l.drafts.formal_subject) || '');
  const promise = c.i_promised ? '<label class="promise"><input type="checkbox" id="d-promise"' + (l.promiseDone ? ' checked' : '') + '><span><b>You promised:</b> ' + esc(c.i_promised) + '</span></label>' : '';
  const research = r == null ? '' : !r.found ? '<p class="reason">' + esc((r && (r.note || r.error)) ? 'No reliable company information found. ' + (r.note || '') : 'No reliable company information found.') + '</p>' :
    '<p>' + esc(r.one_liner) + '</p><dl class="kv">' + kv('Industry', r.industry) + kv('Size', r.size) + kv('HQ', r.hq) + kv('Website', r.website ? '<a href="' + esc(link(r.website)) + '" target="_blank" rel="noopener">' + esc(r.website) + '</a>' : '', true) + '</dl>' +
    (r.recent_news && r.recent_news.length ? '<ul class="news">' + r.recent_news.slice(0, 3).map(n => '<li>' + (n.url ? '<a href="' + esc(n.url) + '" target="_blank" rel="noopener">' + esc(n.headline) + '</a>' : esc(n.headline)) + (n.date ? ' <small>' + esc(n.date) + '</small>' : '') + '</li>').join('') + '</ul>' : '') +
    (r.relevance ? '<p class="quote">' + esc(r.relevance) + '</p>' : '') +
    (r.sources && r.sources.length ? '<p class="srcs">Sources: ' + r.sources.slice(0, 4).map(s => '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title || host(s.url)) + '</a>').join(' · ') + '</p>' : '');
  const html = '<div class="in">' + head + '<div class="body">' +
    '<div class="sec"><h2>How hot? <small>one tap</small></h2><div class="seg" role="group" aria-label="Temperature">' + ['hot', 'warm', 'cool'].map(t => '<button data-t="' + t + '" aria-pressed="' + (l.temperature === t) + '">' + (sug.temperature === t && !l.temperature ? '<span class="ai">AI pick</span>' : '') + t[0].toUpperCase() + t.slice(1) + '</button>').join('') + '</div>' +
      '<div class="chips" role="group" aria-label="Relationship">' + Object.entries(TYPES).map(([k, v]) => '<button data-type="' + k + '" aria-pressed="' + ((l.type || sug.type) === k) + '">' + v + '</button>').join('') + '</div>' +
      (sug.reason ? '<p class="reason">AI: ' + esc(sug.reason) + '</p>' : '') + '</div>' +
    '<div class="sec"><h2>The conversation <button class="link" id="d-context" type="button">+ Voice note or photo</button></h2>' + (!c.summary && !c.their_words ? '<p class="reason">No conversation notes yet. Add a voice note so the follow-up can quote what they said.</p>' : '') + (c.summary ? '<p>' + esc(c.summary) + '</p>' : '') + (c.their_words ? '<p class="quote">"' + esc(c.their_words) + '"</p>' : '') + promise +
      '<dl class="kv">' + kv('They owe you', c.they_promised) + kv('Next step', c.next_step) + kv('Met at', c.where_met) + '</dl>' + thumbs(l) + (l.audio ? '<audio controls id="d-audio" style="width:100%;margin-top:6px"></audio>' : '') + '</div>' +
    '<div class="sec"><h2>Their company <small>found online</small></h2>' + (r == null ? '<p class="reason">Not researched yet.</p><button class="ghost" id="d-research" type="button" style="width:100%">Research company and draft messages</button>' : research) + '</div>' +
    '<div class="sec" id="compose"><h2>Follow up <small>' + (l.log.length ? 'last sent ' + esc(ago(l.log[l.log.length - 1].at)) : 'nothing sent yet') + '</small></h2>' +
      '<div class="tiers" role="group" aria-label="Message type">' + Object.entries(TIERS).map(([k, v]) => '<button data-tier="' + k + '" aria-pressed="' + (tier === k) + '">' + v[0] + '<small>' + v[1] + '</small></button>').join('') + '</div>' +
      (tier === 'formal' ? '<label for="d-subject" class="vh">Subject</label><input id="d-subject" value="' + esc(subject) + '" placeholder="Subject" style="margin-bottom:8px">' : '') +
      '<label for="d-text" class="vh">Message</label><textarea id="d-text" rows="' + (tier === 'formal' ? 10 : 5) + '">' + esc(text) + '</textarea>' +
      '<div class="tweaks" role="group" aria-label="Adjust">' + ['Shorter', 'Warmer', 'More formal', 'Arabic', 'English'].map(t => '<button data-tweak="' + t + '">' + t + '</button>').join('') + '</div>' +
      '<div class="send">' + sendButtons(l, tier) + '</div>' +
      '<p class="fine">Nothing is sent until you press send in WhatsApp, your mail app or LinkedIn. Replace any [link] before sending.</p></div>' +
    '<div class="sec"><h2>Status <small>' + (l.nextFollowUp && l.status === 'open' ? 'next follow-up ' + esc(fmtDay(l.nextFollowUp)) : '') + '</small></h2><div class="status" role="group" aria-label="Status">' + Object.entries(STATUS).map(([k, v]) => '<button data-status="' + k + '" aria-pressed="' + (l.status === k) + '">' + v + '</button>').join('') + '</div>' +
      (l.log.length ? '<ul class="log">' + l.log.map(x => '<li>' + esc(new Date(x.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + ': ' + esc(x.what) + '</li>').join('') + '</ul>' : '') +
      '<label for="d-notes" class="vh">Notes</label><textarea id="d-notes" rows="2" placeholder="Your notes" style="margin-top:10px">' + esc(l.notes || '') + '</textarea></div>' +
    '<details class="sec"><summary><b>Edit contact details</b></summary><div class="edit">' + [['name', 'Name'], ['title', 'Title'], ['company', 'Company'], ['email', 'Email'], ['phone', 'Phone (with country code)'], ['linkedin', 'LinkedIn URL'], ['website', 'Website'], ['country', 'Country']].map(([k, lab]) => '<label>' + lab + '<input data-p="' + k + '" value="' + esc(p[k] || '') + '"></label>').join('') + '</div></details>' +
    '<div class="row gap" style="margin:16px 0"><button class="ghost" id="d-vcf" style="flex:1">Save to contacts</button><button class="danger" id="d-del" style="flex:1">Delete</button></div></div></div>';
  $('#sheet').innerHTML = html;
  if (l.audio) { const a = $('#d-audio'); if (a) a.src = URL.createObjectURL(l.audio); }
  bindDetail(l);
}
function kv(k, v, raw) { return v ? '<dt>' + k + '</dt><dd>' + (raw ? v : esc(v)) + '</dd>' : ''; }
function thumbs(l) { return l.images.length ? '<div class="thumbs">' + l.images.map((s, i) => '<img alt="Card ' + (i + 1) + '" src="' + s + '">').join('') + '</div>' : ''; }
function link(u) { return /^https?:\/\//i.test(u) ? u : 'https://' + u; }
function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } }
function digits(p) { return String(p || '').replace(/[^0-9]/g, '').replace(/^00/, ''); }
function sendButtons(l, tier) {
  const p = l.person;
  const out = [];
  if (tier !== 'formal') out.push('<button class="wa" data-send="wa">WhatsApp' + (digits(p.phone).length >= 8 ? '' : ' (pick chat)') + '</button>');
  if (p.email) out.push('<button class="em" data-send="email">Email</button>');
  else if (tier === 'formal') out.push('<button class="em" data-send="email">Email (add address)</button>');
  out.push('<button data-send="linkedin">LinkedIn</button>');
  out.push('<button data-send="copy">Copy</button>');
  return out.join('');
}
function bindDetail(l) {
  const sh = $('#sheet');
  $('#d-back', sh).onclick = closeLead;
  const del = $('#d-del', sh); if (del) del.onclick = async () => { if (del.dataset.armed) { await Leads.del(l.id); toast('Deleted'); closeLead(); await refresh(); } else { del.dataset.armed = '1'; del.textContent = 'Tap again to delete'; } };
  const retry = $('#d-retry', sh); if (retry) retry.onclick = async () => { l.errors = 0; l.error = ''; await save(l); processQueue(); renderDetail(); };
  if (l.stage !== 'ready') return;
  sh.onclick = async e => {
    const b = e.target.closest('button'); if (!b || b.id === 'd-back' || b.id === 'd-del') return;
    if (b.dataset.t) { l.temperature = b.dataset.t; if (!l.type) l.type = (l.suggestion && l.suggestion.type) || 'other'; await save(l); renderDetail(); }
    else if (b.dataset.type) { l.type = b.dataset.type; await save(l); renderDetail(); }
    else if (b.dataset.tier) { state.tier = b.dataset.tier; renderDetail(); }
    else if (b.dataset.status) { l.status = b.dataset.status; l.log.push({ at: Date.now(), what: 'Marked ' + STATUS[l.status] }); await save(l); renderDetail(); }
    else if (b.dataset.tweak) await tweak(l, b);
    else if (b.dataset.send) await send(l, b.dataset.send);
    else if (b.id === 'd-context') { const tgt = l; closeLead(); show('capture'); startAttach(tgt); }
    else if (b.id === 'd-research') { l.stage = 'extracted'; l.errors = 0; await save(l); closeLead(); toast('Researching ' + (l.person.company || 'the company') + '…'); processQueue(); }
    else if (b.id === 'd-vcf') download(fileName(l.person.name || 'contact') + '.vcf', vcard(l), 'text/vcard');
  };
  $('#d-text', sh).addEventListener('input', debounce(async e => { l.edits = l.edits || {}; l.edits[state.tier] = e.target.value; await save(l); }, 400));
  const subj = $('#d-subject', sh); if (subj) subj.addEventListener('input', debounce(async e => { l.edits = l.edits || {}; l.edits.subject = e.target.value; await save(l); }, 400));
  $('#d-notes', sh).addEventListener('input', debounce(async e => { l.notes = e.target.value; await save(l); }, 400));
  const pr = $('#d-promise', sh); if (pr) pr.onchange = async () => { l.promiseDone = pr.checked; if (pr.checked) l.log.push({ at: Date.now(), what: 'Promise delivered: ' + l.conversation.i_promised }); await save(l); };
  $$('[data-p]', sh).forEach(inp => inp.addEventListener('change', async () => { l.person[inp.dataset.p] = inp.value.trim(); await save(l); renderDetail(); }));
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
async function tweak(l, btn) {
  const text = $('#d-text').value; const subj = $('#d-subject') ? $('#d-subject').value : '';
  btn.disabled = true; const old = btn.textContent; btn.textContent = '…';
  try {
    const r = await api('draft', { mode: 'tweak', tier: state.tier, instruction: old, text, subject: subj, lead: slim(l), me: me() });
    l.edits = l.edits || {}; l.edits[state.tier] = r.text || text; if (state.tier === 'formal' && r.subject) l.edits.subject = r.subject;
    await save(l); renderDetail();
  } catch (e) { toast(e.status === 401 ? 'Check your app passcode in Settings.' : navigator.onLine ? 'Could not adjust: ' + e.message : 'You are offline. Edit by hand for now.'); btn.disabled = false; btn.textContent = old; }
}
async function send(l, how) {
  const text = $('#d-text').value.trim(); const subj = $('#d-subject') ? $('#d-subject').value.trim() : ((l.drafts && l.drafts.formal_subject) || ('Great meeting you at ' + settings().event));
  const p = l.person; const tierName = TIERS[state.tier][0];
  if (!text) { toast('Write a message first.'); return; }
  if (how === 'copy') { toast((await copy(text)) ? 'Copied' : 'Copy blocked. Select the text and copy.'); return; }
  if (how === 'wa') { const d = digits(p.phone); const url = 'https://wa.me/' + (d.length >= 8 ? d : '') + '?text=' + encodeURIComponent(text); const w = window.open(url, '_blank'); if (w) { try { w.opener = null; } catch {} } else location.href = url; }
  if (how === 'email') { if (!p.email) { toast('Add their email in "Edit contact details".'); return; } location.href = 'mailto:' + encodeURIComponent(p.email) + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(text); }
  if (how === 'linkedin') { const ok = await copy(text); const lw = window.open(p.linkedin ? link(p.linkedin) : 'https://www.linkedin.com/search/results/people/?keywords=' + encodeURIComponent([p.name, p.company].filter(Boolean).join(' ')), '_blank'); if (lw) { try { lw.opener = null; } catch {} } toast(ok ? 'Message copied. Paste it in LinkedIn.' : 'Opened LinkedIn.'); }
  const country = FRI_SAT.includes(p.country) ? p.country : (p.country || settings().country);
  const gap = { hot: 2, warm: 4, cool: 7 }[l.temperature || 'warm'] || 4;
  l.log.push({ at: Date.now(), what: tierName + ' message via ' + ({ wa: 'WhatsApp', email: 'email', linkedin: 'LinkedIn' }[how]) });
  l.nextFollowUp = addWorkdays(today(), gap, country);
  await save(l); setTimeout(renderDetail, 400);
}

/* ---------- export ---------- */
function splitName(n) { const t = String(n || '').trim().split(/\s+/).filter(Boolean); if (t.length < 2) return [t[0] || '', '']; let i = t.length - 1; while (i > 1 && /^(al|el|bin|bint|ibn|abu|abdul|van|de|da|del|von)$/i.test(t[i - 1])) i--; return [t.slice(0, i).join(' '), t.slice(i).join(' ')]; }
function fileName(s) { return String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'leads'; }
function vcard(l) {
  const p = l.person; const v = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const [first, last] = splitName(p.name);
  return ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + v(last) + ';' + v(first) + ';;;', 'FN:' + v(p.name), p.company ? 'ORG:' + v(p.company) : '', p.title ? 'TITLE:' + v(p.title) : '', p.phone ? 'TEL;TYPE=CELL:' + v(p.phone) : '', p.email ? 'EMAIL;TYPE=WORK:' + v(p.email) : '', p.website ? 'URL:' + v(link(p.website)) : '', p.linkedin ? 'URL:' + v(link(p.linkedin)) : '', 'NOTE:' + v('Met at ' + settings().event + (l.conversation.where_met ? ' (' + l.conversation.where_met + ')' : '') + '. ' + (l.conversation.summary || '')), 'END:VCARD'].filter(Boolean).join('\r\n');
}
function csv(rows) {
  const cols = ['First Name', 'Last Name', 'Email', 'Phone Number', 'Job Title', 'Company Name', 'Website URL', 'Country/Region', 'LinkedIn', 'Lead Status', 'Temperature', 'Relationship', 'Their Words', 'Conversation Summary', 'I Promised', 'Promise Delivered', 'They Promised', 'Next Step', 'Company Notes', 'Last Contacted', 'Next Follow-up', 'Messages Sent', 'Event', 'Captured At', 'My Notes'];
  const q = s => { if (s && typeof s === 'object' && 'raw' in s) return s.raw; s = String(s == null ? '' : s); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s; };
  const ev = settings().event;
  const lines = rows.map(l => { const p = l.person || {}, c = l.conversation || {}, r = l.research || {}; const [first, last] = splitName(p.name); const sent = l.log.filter(x => /message via/.test(x.what));
    return [first, last, p.email, { raw: String(p.phone || '').replace(/[^0-9+()\s-]/g, '') }, p.title, p.company, p.website, p.country, p.linkedin, STATUS[l.status], l.temperature, TYPES[l.type] || '', c.their_words, c.summary, c.i_promised, l.promiseDone ? 'Yes' : (c.i_promised ? 'No' : ''), c.they_promised, c.next_step, r.found ? [r.one_liner, r.relevance].filter(Boolean).join(' ') : '', sent.length ? new Date(sent[sent.length - 1].at).toISOString().slice(0, 10) : '', l.status === 'open' ? l.nextFollowUp : '', sent.length, ev, new Date(l.createdAt).toISOString(), l.notes].map(q).join(','); });
  return '﻿' + cols.join(',') + '\r\n' + lines.join('\r\n');
}
$('#export-open').onclick = () => { $('#export').hidden = false; };
$('#ex-close').onclick = () => { $('#export').hidden = true; };
$('#export').addEventListener('click', e => { if (e.target.id === 'export') $('#export').hidden = true; });
$('#ex-csv').onclick = () => { const rows = state.leads.filter(l => l.stage === 'ready'); if (!rows.length) { toast('No processed leads yet.'); return; } download(fileName(settings().event) + '-leads-' + today() + '.csv', csv(rows), 'text/csv;charset=utf-8'); };
$('#ex-vcf').onclick = () => { const rows = state.leads.filter(l => l.stage === 'ready' && l.person.name); if (!rows.length) { toast('No contacts yet.'); return; } download(fileName(settings().event) + '-contacts.vcf', rows.map(vcard).join('\r\n'), 'text/vcard'); };

/* ---------- settings ---------- */
function fillHello() { const s = settings(); const first = (s.name || '').trim().split(/\s+/)[0]; $('#hello').textContent = first ? 'Hello, ' + first + '!' : 'Hello!'; $('#me-name').textContent = s.name || 'You'; $('#me-av').textContent = (s.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase() || '?'; }
function fillSettings() { fillHello(); const s = settings(); const f = $('#settings'); for (const [k, v] of Object.entries(s)) if (f.elements[k]) f.elements[k].value = v; }
$('#settings').addEventListener('submit', e => { e.preventDefault(); const f = e.target; const s = settings(); for (const k of Object.keys(DEFAULTS)) if (f.elements[k]) s[k] = f.elements[k].value.trim(); saveSettingsObj(s); fillHello(); toast('Saved'); processQueue(); });
$('#test').onclick = async () => {
  const f = $('#settings'); const s = settings(); s.passcode = f.elements.passcode.value.trim(); saveSettingsObj(s);
  try { const r = await fetch('/api/health', { headers: { 'x-app-passcode': s.passcode } }); const j = await r.json(); toast(r.ok ? 'Connected. AI is ready.' : (j.error || 'Not connected')); }
  catch { toast('Could not reach the server. Are you online?'); }
};
async function backupData() {
  const all = await Leads.all();
  const out = await Promise.all(all.map(async l => ({ ...l, audio: l.audio ? { b64: await blobToB64(l.audio), type: l.audioMime } : null })));
  download('keeper-backup-' + today() + '.json', JSON.stringify({ v: 1, settings: { ...settings(), passcode: '' }, leads: out }), 'application/json');
}
$('#backup').onclick = backupData;
$('#restore').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); let n = 0;
    for (const l of j.leads || []) { if (l.audio && l.audio.b64) { const bin = atob(l.audio.b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); l.audio = new Blob([u], { type: l.audio.type }); } else l.audio = null; await Leads.put(l); n++; }
    toast('Restored ' + n + ' leads'); await refresh();
  } catch { toast('That file is not a Keeper backup.'); }
  e.target.value = '';
});
$('#wipe').onclick = async e => { const b = e.currentTarget; if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again: this cannot be undone'; return; } await Leads.clear(); b.dataset.armed = ''; b.textContent = 'Delete all leads'; toast('All leads deleted'); await refresh(); };

/* ---------- import (GITEX app export, other event apps, CSV/XLSX) ---------- */
let imp = null;
$('#import-open').onclick = () => { imp = null; $('#im-step1').hidden = false; $('#im-step2').hidden = true; $('#import').hidden = false; };
$('#im-close').onclick = () => { $('#import').hidden = true; };
$('#import').addEventListener('click', e => { if (e.target.id === 'import') $('#import').hidden = true; });
$('#im-file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const t = await readTable(f);
    if (!t.rows.length) { toast('No rows found in that file.'); return; }
    imp = { file: f.name, ...t, map: guessMapping(t.headers) };
    renderImport();
  } catch (err) { toast(err.message || 'Could not read that file.'); }
});
function renderImport() {
  const opts = '<option value="">(none)</option>' + imp.headers.map((h, i) => '<option value="' + i + '">' + esc(h || 'Column ' + (i + 1)) + '</option>').join('');
  $('#im-map').innerHTML = FIELDS.map(([k, lab]) => '<label>' + lab + '<select data-f="' + k + '">' + opts + '</select></label>').join('');
  $$('#im-map select').forEach(sel => { sel.value = imp.map[sel.dataset.f] != null ? String(imp.map[sel.dataset.f]) : ''; sel.onchange = () => { imp.map[sel.dataset.f] = sel.value === '' ? null : +sel.value; summarize(); }; });
  $('#im-step1').hidden = true; $('#im-step2').hidden = false; summarize();
}
function planImport() {
  const existing = state.leads.map(l => l.person || {});
  let add = 0, merge = 0, skip = 0; const seen = [];
  const items = imp.rows.map(r => rowToPerson(r, imp.map)).filter(x => { if (!x.person.name && !x.person.email && !x.person.phone) { skip++; return false; } return true; });
  for (const x of items) {
    if (existing.some(p => isSame(p, x.person))) { x.merge = true; merge++; }
    else if (seen.some(p => isSame(p, x.person))) { x.dup = true; skip++; }
    else { add++; seen.push(x.person); }
  }
  return { items, add, merge, skip };
}
function summarize() {
  const p = planImport();
  $('#im-summary').innerHTML = '<b>' + esc(imp.file) + '</b>: ' + imp.rows.length + ' rows. <b>' + p.add + ' new</b>' + (p.merge ? ', ' + p.merge + ' already in your list (missing details get filled in, nothing is overwritten)' : '') + (p.skip ? ', ' + p.skip + ' skipped (empty or duplicate)' : '') + '. Check the column matches below.';
  $('#im-go').textContent = 'Import ' + (p.add + p.merge) + ' contact' + (p.add + p.merge === 1 ? '' : 's');
  $('#im-go').disabled = !(p.add + p.merge);
}
$('#im-go').onclick = async () => {
  const p = planImport(); const ai = $('#im-ai').checked; const now = Date.now(); let i = 0;
  for (const x of p.items) {
    if (x.dup) continue;
    const target = x.merge ? state.leads.find(l => isSame(l.person || {}, x.person)) : null;
    if (target) {
      for (const [k, v] of Object.entries(x.person)) if (v && !target.person[k]) target.person[k] = v;
      if (x.notes && !(target.note || '').includes(x.notes)) target.note = [target.note, 'From event app: ' + x.notes].filter(Boolean).join('\n');
      target.log.push({ at: now, what: 'Matched in import from ' + imp.file });
      await Leads.put(target); continue;
    }
    const ts = Date.parse(x.date);
    await Leads.put({ id: uid(), createdAt: isNaN(ts) ? now - i++ : ts, source: 'import', importFile: imp.file, stage: ai ? 'extracted' : 'ready', images: [], audio: null, audioMime: '', note: x.notes ? 'From event app: ' + x.notes : '', qr: [], person: x.person, conversation: { summary: x.notes || '' }, research: null, suggestion: x.temperature ? { temperature: x.temperature, type: 'other', reason: 'From the rating in your event app export.' } : null, temperature: '', type: '', status: 'open', drafts: null, log: [{ at: now, what: 'Imported from ' + imp.file }], promiseDone: false, nextFollowUp: '', notes: '', keepPerson: true });
  }
  $('#import').hidden = true; toast('Imported ' + (p.add + p.merge) + '. Add a voice note to anyone you remember well.');
  state.filter = 'review'; await refresh(); show('leads'); if (ai) processQueue();
};

/* ---------- boot ---------- */
(async () => {
  fillSettings(); setNet(); recLabel(); updateSave();
  if (!settings().name) setTimeout(() => toast('First, add your name and company under You.'), 600);
  await refresh(); processQueue();
  setInterval(processQueue, 30000);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
