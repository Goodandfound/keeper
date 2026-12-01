# Keeper: build prompts for Lovable (paste in order)

**How to use:**
- Paste one prompt, let Lovable finish, check the result on your phone, then paste the next.
- Where a prompt says **"then paste the contents of `<file>`"**, open that file in this folder on GitHub, copy all of it, and paste it in the same message, directly under the prompt.
- Reference repo (working, tested version and these specs): **https://github.com/Goodandfound/keeper**

---

## Prompt 1: Project, design system, app shell

```
We're building "Keeper by good&found", a mobile-first web app (installable PWA) for professionals networking at events, starting with GITEX Global 2026 in Dubai. After a conversation, the user photographs the person's business card and records a short voice note; Keeper turns it into a lead with context, researches the company, lets the user score it in one tap, and drafts a personal follow-up they edit and send from their own WhatsApp, email or LinkedIn. Leads export to any CRM.

A working reference version (plain JS + serverless functions) and the full specs are at https://github.com/Goodandfound/keeper — the /lovable folder has the product spec, design spec and AI prompts. Use it as the source of truth for behaviour and AI logic. Do NOT copy its visual design; follow the design system below.

In this first step, only set up:
1. Lovable Cloud enabled (we'll need auth, database, storage and edge functions later).
2. The design system below as Tailwind theme tokens + shadcn component overrides.
3. The app shell: mobile top bar + bottom tab bar (Leads · Capture · Settings), desktop (≥1024px) left sidebar layout, and empty placeholder pages for Leads, Capture, Settings with proper titles and empty states. No fake data.
4. PWA basics: manifest (name "Keeper", short_name "Keeper", theme #171BA0, background #F7F7F8), icons, iOS meta tags.

The design must look like a calm, professional business tool (think Linear, Attio, Stripe Dashboard) and must NOT look AI-generated. Here is the design system — follow it exactly:
```
Then paste the full contents of **`01-design-spec.md`** under it.

**Check before moving on:**
- No gradients or glows anywhere.
- The top bar reads "Keeper by good&found", with the serif wordmark.
- The tab bar is plain, with no floating glowing button.

---

## Prompt 2: Accounts, onboarding, profile, privacy pages

```
Add authentication and onboarding.

- Sign-in page (public): email magic link + "Continue with Google". Heading "Every conversation worth keeping." Sub-line "Photograph the card, say what you discussed, follow up the same day." Under the button: "Your leads are private to you. Export or delete them anytime." Footer: "© good&found · Privacy · Terms · support@goodandfound.com".
- Database table `profiles` (id = auth user id) with: name, role, company, one_liner, deck_url, calendar_url, event (default 'GITEX Global 2026'), country (UAE|KSA|Qatar|Bahrain|Kuwait|Oman|Other, default UAE), language ('en'|'ar', default 'en'), plan ('free'|'event_pass'|'pro', default 'free'), plan_expires_at, created_at. Row-level security: users read/update only their own row.
- Table `events` (id, user_id, at, name, meta jsonb), insert-only for the signed-in user. Log 'signup' on first sign-in.
- Onboarding (first sign-in only, single screen): Your name*, Company*, Your role, "What you do, in one line"* (helper: "Used when drafting your follow-ups"), Deck or company profile link, Booking link, Event, Country you work in, Message language. Button "Start capturing" → Capture tab.
- Settings page: the same fields (editable, saved with a quiet toast), a "Plan and usage" card (meter "0 of 100 free leads used" — wire the number later), a "Your data" card with "Export everything" and "Delete account and all data" (confirmation dialog; deletes profile, leads, media files, events; signs out). Note where data is stored.
- Public pages /privacy and /terms: clear plain-language drafts (what we collect: account details, the leads you capture including card photos and voice notes, usage events; why; processors: Lovable Cloud hosting/database, AI model provider for reading cards and drafting, web research provider, payment provider; retention: until you delete; your rights: export and delete anytime; contact). Label both "Draft — to be reviewed by counsel".

Keep the design system from step 1 exactly. No illustrations, no gradients, no emoji.
```

---

## Prompt 3: Capture (photos, voice, QR, offline queue)

```
Build the Capture screen and lead storage.

Database:
- `leads` table: id, user_id, created_at, source ('capture'|'import'), stage ('queued'|'processing'|'ready'|'failed'), error, person jsonb, conversation jsonb, research jsonb, suggestion jsonb, temperature, rel_type, status (default 'open'), next_follow_up date, promise_done bool default false, notes, drafts jsonb, edits jsonb, transcript, typed_note, qr jsonb, counted bool default false.
- `lead_media`: id, lead_id, user_id, kind ('card_front'|'card_back'|'audio'), path. Private storage bucket 'captures'.
- `activity`: id, lead_id, user_id, at, kind, detail.
- RLS on all: user_id = auth.uid().

Capture screen (mobile-first):
- Title "New conversation", helper "Card photo, then a short voice note."
- Two photo slots side by side, equal size: "Card front" and "Back, badge or QR (optional)". Tapping opens the rear camera (<input type="file" accept="image/*" capture="environment">). Compress client-side to max 1400px longest side, JPEG 0.8. Show the thumbnail in the slot; tap again to retake.
- Read QR codes from each photo automatically (use BarcodeDetector when available, otherwise the jsqr npm package). Parse vCard/MECARD (name, org, title, tel, email, url), LinkedIn URLs, other URLs (digital business cards like Blinq/Popl/HiHello), mailto:/tel:. Anything else = "Badge code (no contact data)". Show a small line under the photos: "QR read: contact card for Lina Haddad". Store parsed results in leads.qr.
- "Record voice note" button: MediaRecorder (prefer audio/mp4 for iOS, else audio/webm), timer while recording ("Recording 0:12 — tap to stop"), auto-stop at 2:00, then an inline player and "Re-record". If the mic is blocked or unsupported, open the typed note and say so.
- "Or type a note" (collapsed textarea). Placeholder: "Sara, CTO at a Dubai fintech. Said 'our SOC drowns in alerts'. I promised our checklist tonight. Hot."
- Helper text: "In your note, say: who they are · what they need, in their words · what you promised · what they promised · the next step."
- Primary button "Save and next" (enabled when there's at least one photo, recording or note). On tap: create the lead (stage 'queued'), upload media, reset the screen instantly for the next person, toast "Saved. Ready for the next person."
- Offline-first: if offline or an upload fails, keep the capture (images + audio blob) in IndexedDB and retry automatically when back online (on 'online' event and every 30s). Show a slim banner "Offline — captures are saved and will upload automatically."
- Under the button, a compact queue of this session's captures with status text ("Uploading", "Reading card", "Researching company", "Drafting", "Ready").
- Log event 'capture'.

Don't build the AI processing yet — leave stage 'queued'.
```

---

## Prompt 4: AI processing

```
Add AI processing as an edge function `process-lead`, triggered right after a lead's media upload completes (and retried for any 'queued' lead older than 2 minutes).

Steps:
1. Server-side free-limit check: if the user's plan is 'free' (or event_pass expired) and they already have 100 leads with counted = true, set stage 'failed', error 'limit', return 402. The client then shows the Upgrade sheet (built later — for now show a toast "You've used your 100 free leads").
2. EXTRACT — one multimodal call through Lovable's built-in AI (choose a fast, capable multimodal model) with the card image(s), the voice note audio, the typed note, today's date, the parsed QR data and any known contact details. Use prompt A from the AI prompts below, temperature 0.1, JSON output. If the chosen model cannot accept audio, transcribe the audio first with a model that can, then run extraction on the transcript. Save the transcript.
3. MERGE: contact fields the user already confirmed win; for QR vCards, email and phone from the QR win over text read from the card; otherwise QR fields only fill blanks. Validate enums (temperature hot|warm|cool default warm; type buyer|partner|investor|talent|other default other).
4. RESEARCH — only if there's a company or website: call a web research provider with live sources. Recommend and set up the Perplexity connector for this (I'll add the key via the connector form, never in chat). Use prompt B. Keep source URLs (dedupe, max 6). On any failure set research = {found:false} and continue.
5. DRAFT — one call with prompt C (temperature 0.5) producing quick, considered, formal_subject, formal_body in the lead's language.
6. Set stage 'ready', counted = true (first time only), log event 'processed'. On errors: stage 'failed' with a short human error; allow "Try again" from the UI (max 3 automatic retries).

Also add edge function `redraft` for adjustments (prompt D, temperature 0.4): input lead id, tier, current text/subject, instruction (Shorter|Warmer|More formal|Arabic|English); returns text and subject.

Use the prompts below exactly. Never let the client call the AI directly; all calls go through edge functions.
```
Then paste the full contents of **`03-ai-prompts.md`** under it.

**Check:** capture a real card plus voice note. Within about 30 seconds the lead should have a name, their words, a promise, company facts with source links, and three drafts. Then look at Lovable's **AI usage dashboard** and write down the cost of one lead.

---

## Prompt 5: Leads list and lead detail (with one-tap scoring)

```
Build the Leads list and Lead detail exactly per the product spec (https://github.com/Goodandfound/keeper/blob/main/lovable/02-product-spec.md §1.4–1.5) and the design system.

Leads list:
- Stat strip in one bordered card: To review · Follow up today · Hot · Followed up (e.g. "12 / 40").
- Segmented filter: To review (ready but no temperature yet, plus anything processing/failed) · Follow up today (has temperature, status open, and next_follow_up ≤ today or never contacted) · All. Search by name/company.
- One bordered card containing rows separated by dividers: initials avatar (36px, 8px radius), name, "Title, Company" (secondary), right side: temperature badge or a neutral "Score" badge; processing rows show a skeleton subtitle with the stage ("Reading card…"); failed rows show "Failed — tap to retry".
- Sort: in To review / Follow up today: Hot, Warm, Cool, unscored, then newest.
- Empty states per filter with one sentence and one action.

Lead detail (full screen on mobile; right pane on desktop with the list on the left):
- Header: name, "Title · Company", small neutral tags (type, country, "Captured 2h ago" / "From event app", "Next: Tue 9 Dec").
- Score card: segmented Hot / Warm / Cool. If the user hasn't scored yet, mark the AI's suggestion with a small "Suggested" label but don't select it — the user's tap decides and saves instantly. Type chips: Buyer · Partner · Investor · Talent · Other (pre-select the suggestion). One-line reason from the AI in secondary text.
- Conversation card: summary; their words as a quote block; "You promised: …" with a checkbox (logs activity 'promise'); They owe you / Next step / Met at as a two-column list; card photo thumbnails (tap to enlarge) and voice-note playback; action "Add voice note or photo" which opens Capture in "adding to <name>" mode and re-runs processing while keeping confirmed contact fields.
- Company card titled "Their company" with "Found online · N sources": one-liner, Industry / Size / HQ / Website, up to 3 news items with dates and links, "Why it matters" line, source links. If not researched: "Research company" button. If nothing found: "No reliable information found."
- Contact details (collapsible, editable inline: name, title, company, email, phone, LinkedIn, website, country).
- Actions at the bottom: "Save to contacts" (.vcf download) and "Delete" (confirm).
Build the Follow-up card in the next step — leave a placeholder section titled "Follow up".
```

---

## Prompt 6: Follow-up composer and sending

```
Build the "Follow up" card on Lead detail and the follow-up scheduling.

- Segmented control: Quick (WhatsApp, 2 lines) · Considered (with a hook) · Formal (email + deck). Default: Quick for Hot/Warm, Considered for Cool.
- Editable textarea with the draft for the selected tier (Formal also has a Subject input). User edits auto-save to leads.edits (per tier) and always take precedence over the original draft.
- Adjust buttons (small secondary buttons): Shorter · Warmer · More formal · Arabic · English → call the `redraft` edge function; show a spinner inside the pressed button only.
- Send buttons:
  • WhatsApp (green #128C4A): open https://wa.me/<digits only, strip leading 00>?text=<encoded> in a new tab. If no valid phone (<8 digits), open https://wa.me/?text=… so the user picks the chat.
  • Email (primary blue): mailto: with subject and body. If no email, prompt to add it in Contact details.
  • LinkedIn: copy the text to the clipboard, then open their LinkedIn URL or a people search for "name company"; toast "Message copied — paste it in LinkedIn".
  • Copy.
- Helper text: "Nothing is sent until you press send in WhatsApp, Mail or LinkedIn. Replace any [link] before sending." If the text still contains "[link]", show a subtle warning above the send buttons.
- On any send: add activity ('sent', e.g. "Quick message via WhatsApp"), log event send_whatsapp / send_email / send_linkedin, and set next_follow_up = today + working days by temperature (Hot 2, Warm 4, Cool 7), skipping weekends by the contact's country (fall back to the user's): UAE and Other → Saturday/Sunday off; KSA, Qatar, Bahrain, Kuwait, Oman → Friday/Saturday off.
- Status chips under the composer: Open · Replied · Meeting booked · Not now · Closed (logs activity). Only 'Open' leads appear in "Follow up today".
- Activity log (date · what) and a Notes field.
- Bottom-nav badge on Leads: number of leads due today.
```

---

## Prompt 7: Import from the GITEX app / any spreadsheet

```
Add Import (button in the Leads header; also in the desktop sidebar).

- Sheet/dialog: "Import contacts" — "Scanned badges in the official GITEX app, or have a list from another event app, CRM or spreadsheet? Export it as Excel or CSV and upload it here."
- Parse .xlsx/.csv in the browser with SheetJS (xlsx package). Detect the header row (the first of the top 10 rows that matches the most known headers — files often have a title row first). Auto-map columns by header text: first name, last name, full name, email, phone/mobile/whatsapp, company/organisation, job title/designation/position/role, country/location/city, LinkedIn, website, notes/comments/interest, rating/score/qualification/priority, date/scanned/captured.
- Show a mapping table (field → dropdown of columns, "(none)" allowed) and a live summary: "gitex-export.xlsx: 214 rows · 180 new · 21 already in your list (missing details will be filled in, nothing overwritten) · 13 skipped (empty or duplicate)". Also show how many of the user's free leads this will use and block or warn if it exceeds the remaining allowance.
- Normalise country (UAE/Dubai/Abu Dhabi → UAE; Saudi/Riyadh/Jeddah → KSA; Qatar/Doha → Qatar; Bahrain; Kuwait; Oman; else Other). Rating → suggested temperature (hot/high/A/3/5 → hot; warm/medium/B/2/4 → warm; cold/low/C/1 → cool).
- Dedupe within the file and against existing leads by email (case-insensitive), phone (last 9 digits) or normalised name+company. Existing leads: only fill empty fields, add a note "From event app: …", add activity 'import'.
- Checkbox: "Research each company and draft messages now". If checked, new leads go to stage 'queued' (processed by process-lead, counting toward the limit); if not, they're saved as 'ready' without research/drafts and show a "Research company and draft messages" button on detail (counts when used).
- Imported leads show a small "From event app" tag. After import, open the To review filter and toast "Imported 180 contacts. Add a voice note to anyone you remember well."
- Log event 'import'.
```

---

## Prompt 8: Export

```
Add Export (Leads header + desktop sidebar + Settings → Your data).

- "Download CSV for your CRM": all ready leads. Columns in this order: First Name, Last Name, Email, Phone Number, Job Title, Company Name, Website URL, Country/Region, LinkedIn, Lead Status, Temperature, Relationship, Their Words, Conversation Summary, I Promised, Promise Delivered, They Promised, Next Step, Company Notes, Last Contacted, Next Follow-up, Messages Sent, Event, Captured At, My Notes.
  • UTF-8 with BOM (Arabic must open correctly in Excel).
  • Split names so Arabic particles stay in the surname: "Sara Al Mansoori" → First "Sara", Last "Al Mansoori" (particles: al, el, bin, bint, ibn, abu, abdul, van, de, da, del, von).
  • Prevent CSV formula injection (prefix ' to cells starting with = + - @) EXCEPT the phone column; strip phone to digits, spaces, +, (), -.
  • Filename: "<event>-leads-YYYY-MM-DD.csv".
- "Save all as phone contacts (.vcf)": vCard 3.0 per lead with N (surname split as above), FN, ORG, TITLE, TEL;TYPE=CELL, EMAIL;TYPE=WORK, URL (website and LinkedIn), NOTE ("Met at <event> (<where>). <summary>").
- Short explanation in the dialog: "Standard columns map automatically in HubSpot, Salesforce, Zoho and Pipedrive."
- Log event 'export'.
```

---

## Prompt 9: Free limit, plans and payments

```
Add plans and payments.

- Plans: Free (100 leads total), Event Pass (one-time payment, 30 days unlimited leads, price [EVENT_PASS_PRICE] USD), Pro (monthly subscription, unlimited, price [PRO_PRICE] USD/month).
- Use Lovable's built-in payments; recommend the best provider for a seller based in the UAE selling worldwide (consider Paddle as merchant of record for VAT/sales tax). On successful payment, a webhook updates profiles.plan / plan_expires_at (Event Pass: now + 30 days; Pro: active while subscribed). Add "Manage billing" (customer portal) in Settings for Pro.
- Usage meter everywhere it matters: Settings → Plan and usage ("63 of 100 free leads used", thin progress bar in accent colour), desktop sidebar bottom, and a quiet inline notice on Capture at 80 and 95 used.
- Upgrade sheet (opens when the limit is hit on Save, from Settings, or from the 402 of process-lead): title "Keep capturing", three columns/cards (Free · Event Pass · Pro) with plain feature lists, one button per paid plan, "Payments handled securely by <provider>." No countdown timers, no fake discounts.
- Captures made at the limit are kept (not lost): saved as 'queued' and processed automatically once the user upgrades.
- Log event 'upgrade' with plan and amount.
- The server-side limit in process-lead must check the plan and expiry.
```

---

## Prompt 10: Admin analytics, polish and launch

```
Final step: admin analytics, polish, launch readiness.

Admin (good&found only):
- Route /admin, accessible only if the signed-in email is in the ADMIN_EMAILS secret (comma-separated). Everyone else gets a 404.
- KPIs with 7/30-day toggle and a simple daily line chart (plain, one accent colour): sign-ups, weekly active users, leads captured, leads processed, messages sent (split WhatsApp/email/LinkedIn), exports, imports, upgrades (count + revenue).
- Funnel: signed up → captured ≥1 → sent ≥1 follow-up → hit 100 → upgraded.
- Users table: email, company, signed up, leads used, plan, last active. Sortable, CSV export.
- Admins must never see users' lead contents — aggregate counts and profile fields only. Implement with security-definer SQL functions.

Polish:
- Skeletons for loading states, empty states on every list, human error messages with a next step, no console errors.
- iOS "Add to Home Screen" hint (dismissible, shown once) on first visit in Safari.
- Offline shell via service worker; app opens without a connection and shows queued captures.
- Accessibility pass: labels, focus states, 44px targets, 4.5:1 contrast.
- Meta: title "Keeper by good&found", description "Every conversation worth keeping. Capture event conversations and follow up the same day.", Open Graph image (plain: white background, "Keeper" in Inter 600, "by good&found" in serif, a thin blue rule — no gradients).
- Remove the Lovable badge (Pro plan) and connect the custom domain keeper.goodandfound.com.

Finally, re-check every screen against the design system: no gradients, glows, purple, emoji, sparkles, or "AI-powered" copy; one primary button per screen; borders instead of shadows.
```

---

## Design reset (paste whenever it starts to look "AI-made")

```
The UI has drifted from our design system. Please restore it across all screens:
- Remove every gradient, glow, blur, glassmorphism, purple/violet tone, emoji, sparkle icon and "AI-powered/AI magic" copy.
- Background #F7F7F8; cards white with 1px #E4E4E9 border and NO shadow; radius 8px (buttons/inputs) and 12px (cards); pills only for small badges.
- One accent colour only: #171BA0, used for the primary button, active tab, links and the "Hot" badge. Max one primary button per screen.
- Inter, sentence case, titles 22px/600 (no bigger on working screens), body 15px, labels 12px/500 secondary.
- Lists are one bordered card with divider rows, not floating cards.
- Lucide icons at 1.5 stroke.
Show me the Capture, Leads and Lead detail screens after the fix.
```

## Fix prompt for AI output quality

```
The follow-up drafts aren't good enough. Re-read prompt C in https://github.com/Goodandfound/keeper/blob/main/lovable/03-ai-prompts.md and make sure the `process-lead` draft step uses it word for word with the full context block (sender, deck and booking links, recipient, where we met, their words, promises, next step, temperature, relationship + its one ask, company research talking point, raw note). Drafts must quote their words, deliver the promise with [link], use at most one company fact, and never use the banned phrases.
```
