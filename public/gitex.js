// QR reading (badges, digital business cards, LinkedIn) and spreadsheet import (GITEX app exports, CSV, XLSX).

/* ---------- QR ---------- */
const JSQR_URL = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
let jsqrP;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  if (!jsqrP) jsqrP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = JSQR_URL; s.onload = () => res(window.jsQR); s.onerror = () => { jsqrP = null; rej(new Error('QR reader unavailable offline')); }; document.head.appendChild(s); });
  return jsqrP;
}
function toCanvas(dataUrl, max = 1400) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height); res(c); }; img.onerror = rej; img.src = dataUrl; });
}
export async function decodeQR(dataUrl) {
  try {
    const c = await toCanvas(dataUrl);
    if ('BarcodeDetector' in window) {
      try { const fmts = await BarcodeDetector.getSupportedFormats(); if (fmts.includes('qr_code')) { const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(c); if (r.length) return r[0].rawValue; } } catch {}
    }
    const jsQR = await loadJsQR();
    for (const scale of [1, 0.6]) {
      const cc = scale === 1 ? c : await toCanvas(dataUrl, Math.round(1400 * scale));
      const d = cc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cc.width, cc.height);
      const r = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' });
      if (r && r.data) return r.data;
    }
  } catch {}
  return '';
}
function unfoldVcard(t) { return t.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, ''); }
export function parseQR(raw) {
  const text = String(raw || '').trim(); if (!text) return null;
  const person = {};
  if (/^BEGIN:VCARD/i.test(text)) {
    for (const line of unfoldVcard(text).split(/\r?\n/)) {
      const i = line.indexOf(':'); if (i < 0) continue;
      const key = line.slice(0, i).split(';')[0].toUpperCase(); const val = line.slice(i + 1).replace(/\\,/g, ',').replace(/\\;/g, ';').trim();
      if (key === 'FN') person.name = val;
      else if (key === 'N' && !person.name) { const [l, f] = val.split(';'); person.name = [f, l].filter(Boolean).join(' '); }
      else if (key === 'ORG') person.company = val.split(';')[0];
      else if (key === 'TITLE') person.title = val;
      else if (key === 'TEL' && !person.phone) person.phone = val;
      else if (key === 'EMAIL' && !person.email) person.email = val;
      else if (key === 'URL') { if (/linkedin\.com/i.test(val)) person.linkedin = val; else if (!person.website) person.website = val; }
    }
    return { kind: 'vcard', raw: text.slice(0, 2000), person, label: 'Contact card' + (person.name ? ': ' + person.name : '') };
  }
  if (/^MECARD:/i.test(text)) {
    for (const part of text.slice(7).split(';')) { const i = part.indexOf(':'); if (i < 0) continue; const k = part.slice(0, i).toUpperCase(), v = part.slice(i + 1);
      if (k === 'N') person.name = v.includes(',') ? v.split(',').reverse().join(' ').trim() : v; else if (k === 'TEL') person.phone = v; else if (k === 'EMAIL') person.email = v; else if (k === 'ORG') person.company = v; else if (k === 'URL') person.website = v; }
    return { kind: 'vcard', raw: text.slice(0, 2000), person, label: 'Contact card' + (person.name ? ': ' + person.name : '') };
  }
  if (/^https?:\/\//i.test(text)) {
    if (/linkedin\.com\/(in|pub)\//i.test(text)) return { kind: 'url', raw: text, person: { linkedin: text.split('?')[0] }, label: 'LinkedIn profile' };
    let host = ''; try { host = new URL(text).hostname.replace(/^www\./, ''); } catch {}
    return { kind: 'url', raw: text, person: {}, label: 'Link: ' + host + (/(blinq|popl|hihello|linktr|ovou|v1ce|tapni|mobilocard|haystack|dot\.cards|wave\.?cnct)/i.test(host) ? ' (digital card, read when processed)' : '') };
  }
  if (/^(mailto:)/i.test(text)) return { kind: 'text', raw: text, person: { email: text.slice(7).split('?')[0] }, label: 'Email: ' + text.slice(7).split('?')[0] };
  if (/^(tel:)/i.test(text)) return { kind: 'text', raw: text, person: { phone: text.slice(4) }, label: 'Phone: ' + text.slice(4) };
  return { kind: 'badge', raw: text.slice(0, 300), person: {}, label: 'Badge code (no contact data in it; the printed badge text is read instead)' };
}

/* ---------- spreadsheet reading ---------- */
async function unzip(buf) {
  const dv = new DataView(buf); let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Not a valid .xlsx file');
  const count = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {}; const td = new TextDecoder();
  for (let i = 0; i < count; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    files[td.decode(new Uint8Array(buf, p + 46, nlen))] = { method, csize, lho }; p += 46 + nlen + xlen + clen;
  }
  return async name => {
    const f = files[name]; if (!f) return null;
    const ln = dv.getUint16(f.lho + 26, true), lx = dv.getUint16(f.lho + 28, true);
    const data = new Uint8Array(buf, f.lho + 30 + ln + lx, f.csize);
    if (f.method === 0) return td.decode(data);
    if (!('DecompressionStream' in window)) throw new Error('This browser cannot open .xlsx. Save the file as CSV and try again.');
    const out = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
    return td.decode(out);
  };
}
const xml = s => new DOMParser().parseFromString(s, 'application/xml');
function colIndex(ref) { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return -1; let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; }
async function readXlsx(buf) {
  const get = await unzip(buf);
  let sheetPath = 'xl/worksheets/sheet1.xml';
  try {
    const wb = xml(await get('xl/workbook.xml')); const rels = xml(await get('xl/_rels/workbook.xml.rels'));
    const first = wb.getElementsByTagName('sheet')[0]; const rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
    for (const r of rels.getElementsByTagName('Relationship')) if (r.getAttribute('Id') === rid) { const t = r.getAttribute('Target').replace(/^\//, ''); sheetPath = t.startsWith('xl/') ? t : 'xl/' + t; }
  } catch {}
  const ssText = await get('xl/sharedStrings.xml');
  const shared = ssText ? [...xml(ssText).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const sheet = xml(await get(sheetPath) || '');
  const rows = [];
  for (const row of sheet.getElementsByTagName('row')) {
    const out = [];
    for (const c of row.getElementsByTagName('c')) {
      const i = colIndex(c.getAttribute('r')); const t = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0];
      let val = '';
      if (t === 's') val = shared[+(v && v.textContent)] || '';
      else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
      else val = v ? v.textContent : '';
      out[i < 0 ? out.length : i] = val;
    }
    rows.push(Array.from(out, x => x == null ? '' : String(x)));
  }
  return rows;
}
function readCsv(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/)[0] || '';
  const delim = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
export async function readTable(file) {
  const buf = await file.arrayBuffer();
  const isZip = new Uint8Array(buf.slice(0, 2))[0] === 0x50 && new Uint8Array(buf.slice(0, 2))[1] === 0x4b;
  if (/\.xls$/i.test(file.name) && !isZip) throw new Error('Old .xls files are not supported. Save it as .xlsx or CSV.');
  const rows = (isZip ? await readXlsx(buf) : readCsv(new TextDecoder().decode(buf))).map(r => r.map(c => String(c || '').trim())).filter(r => r.some(Boolean));
  // header = first row (within the first 10) that matches at least two known headers
  let h = 0, best = -1;
  for (let i = 0; i < Math.min(10, rows.length); i++) { const n = rows[i].filter(c => guessField(c)).length; if (n > best) { best = n; h = i; } }
  const headers = rows[h] || []; const body = rows.slice(h + 1);
  return { headers, rows: body };
}

/* ---------- column mapping ---------- */
export const FIELDS = [['first', 'First name'], ['last', 'Last name'], ['full', 'Full name'], ['email', 'Email'], ['phone', 'Phone'], ['company', 'Company'], ['title', 'Job title'], ['country', 'Country'], ['linkedin', 'LinkedIn'], ['website', 'Website'], ['notes', 'Notes'], ['rating', 'Rating / interest'], ['date', 'Date scanned']];
const RULES = [
  ['linkedin', /linkedin/i], ['email', /e-?mail/i], ['first', /^(first|given|fore)\s*_?name|^fname$/i], ['last', /^(last|sur|family)\s*_?name|^lname$|^surname$/i],
  ['full', /^(full\s*)?name$|^contact(\s*name)?$|^attendee(\s*name)?$|^visitor(\s*name)?$|^lead(\s*name)?$/i],
  ['phone', /phone|mobile|^tel|whats\s*app|contact\s*(no|number)|cell/i], ['company', /company|organi[sz]ation|employer|^account|^business/i],
  ['title', /title|designation|position|^role|job/i], ['country', /country|^location|^city/i], ['website', /website|^url$|^web/i],
  ['rating', /rating|score|qualif|temperature|priority|lead\s*type|^grade/i], ['notes', /note|comment|remark|interest|question|message|description/i],
  ['date', /date|time|scanned|captured|created|^when/i]
];
export function guessField(header) { const h = String(header || '').trim(); for (const [f, re] of RULES) if (re.test(h)) return f; return ''; }
export function guessMapping(headers) { const map = {}; headers.forEach((h, i) => { const f = guessField(h); if (f && map[f] == null) map[f] = i; }); return map; }
const COUNTRY = [[/emirates|uae|dubai|abu dhabi|sharjah/i, 'UAE'], [/saudi|ksa|riyadh|jeddah|dammam/i, 'KSA'], [/qatar|doha/i, 'Qatar'], [/bahrain|manama/i, 'Bahrain'], [/kuwait/i, 'Kuwait'], [/oman|muscat/i, 'Oman']];
export function normCountry(s) { if (!s) return ''; for (const [re, c] of COUNTRY) if (re.test(s)) return c; return 'Other'; }
export function ratingToTemp(s) { const v = String(s || '').toLowerCase(); if (!v) return ''; if (/hot|high|^a$|^3$|^5$|strong/.test(v)) return 'hot'; if (/warm|med|^b$|^2$|^4$/.test(v)) return 'warm'; if (/cold|cool|low|^c$|^1$/.test(v)) return 'cool'; return ''; }
export function rowToPerson(row, map) {
  const g = f => map[f] != null && map[f] !== '' ? String(row[map[f]] || '').trim() : '';
  const name = g('full') || [g('first'), g('last')].filter(Boolean).join(' ');
  return { person: { name, title: g('title'), company: g('company'), email: g('email').toLowerCase(), phone: g('phone'), linkedin: g('linkedin'), website: g('website'), country: normCountry(g('country')), city: '' }, notes: g('notes'), temperature: ratingToTemp(g('rating')), date: g('date') };
}
export function sameKey(p) {
  const d = String(p.phone || '').replace(/\D/g, '');
  return { email: (p.email || '').toLowerCase(), phone: d.length >= 8 ? d.slice(-9) : '', nc: ((p.name || '') + '|' + (p.company || '')).toLowerCase().replace(/[^a-z0-9؀-ۿ|]/g, '') };
}
export function isSame(a, b) { const x = sameKey(a), y = sameKey(b); return (x.email && x.email === y.email) || (x.phone && x.phone === y.phone) || (x.nc.length > 4 && !x.nc.startsWith('|') && !x.nc.endsWith('|') && x.nc === y.nc); }
