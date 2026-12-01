# Keeper: product spec

**One line:** After a conversation at an event, the user photographs the card and records a 20-second voice note. Keeper turns that into a lead with context, finds relevant company information, lets the user score it in one tap, and drafts a personal follow-up that the user edits and sends from their own WhatsApp, email or LinkedIn. Leads export to any CRM.

**Who it's for:** individuals networking at events (founders, sales and partnership leads, investors), starting with GITEX Global 2026: 7 Dec Summit at DWTC, 8–11 Dec Expo at Expo City Dubai.

**Hosted model:** everyone uses keeper.goodandfound.com. 100 leads free, then paid.

---

## 1. Screens and flows

### 1.1 Sign in (public)
- Email magic link, plus "Continue with Google".
- Heading: "Every conversation worth keeping." Sub-line: "Photograph the card, say what you discussed, follow up the same day."
- Trust line and footer (see design spec §8).

### 1.2 Onboarding (first sign-in only, one screen)
- Fields: Your name\*, Company\*, Your role, "What you do, in one line"\* (used in drafts), Deck or company profile link, Booking link (Calendly or Cal.com), Event (default "GITEX Global 2026"), Country you work in (UAE, KSA, Qatar, Bahrain, Kuwait, Oman, Other; default UAE), Message language (English or Arabic).
- Button: "Start capturing".

### 1.3 Capture (main tab)
- Title "New conversation". Helper: "Card photo, then a short voice note."
- Two photo slots side by side: **Card front** and **Back, badge or QR (optional)**. Tapping one opens the camera (`<input type=file accept=image/* capture=environment>`). Compress images in the browser to a longest side of 1400px, JPEG at 0.8 quality.
- **Record voice note** button (MediaRecorder; `audio/mp4` on iOS, webm elsewhere). It shows a timer while recording, stops automatically at 2 minutes, and offers playback and re-record.
- "Or type a note" textarea (collapsed by default). The keyboard's dictation mic works here.
- Read QR codes from photos automatically: vCard, MECARD, LinkedIn URLs, digital-card URLs. GITEX badge QR codes are only an ID. Use the jsQR library or `BarcodeDetector`. Show what was read: "QR: contact card for Lina Haddad".
- **Save and next:** saves immediately and resets for the next person. Processing happens in the background. A small queue under the button shows "Sara Al Mansoori: researching company".
- **Offline:** if there's no connection, store the capture in IndexedDB and upload it when back online. Show "Offline. Captures are saved and will upload automatically." Venue wifi at GITEX is unreliable, so this is essential.
- **Free limit:**
  - When the user has used 100 free leads and has no active plan, Save opens the Upgrade sheet instead.
  - At 80 and 95 leads, show a quiet notice: "You've used 80 of 100 free leads."

### 1.4 Leads (list)
- Stat strip: To review · Follow up today · Hot · Followed up.
- Filters (segmented): **To review** (processed but not yet scored) · **Follow up today** (scored, open, next follow-up date today or earlier, or never contacted) · **All**.
- Search by name or company.
- Rows: avatar initials, name, "Title, Company", temperature badge (or a "Score" badge if unscored), relative time. Rows still processing show a skeleton subtitle such as "Reading card…".
- Header actions: **Import**, **Export**.

### 1.5 Lead detail
- Header: name, title · company, small tags (type, country, "Captured 2h ago" or "From event app", next follow-up date).
- **Score** card:
  - Segmented Hot / Warm / Cool. The AI suggestion is pre-marked with a small "Suggested" label but not selected; the user's tap decides.
  - Below it: type chips (Buyer, Partner, Investor, Talent, Other) and the AI's one-line reason.
- **Conversation** card:
  - Summary, then their words as a quote block.
  - "You promised: …" with a checkbox (logs "Promise delivered").
  - They owe you, next step, where you met.
  - Card thumbnails, voice-note playback, and an "Add voice note or photo" action that re-processes while keeping the existing contact fields.
- **Company** card:
  - One-liner, industry, size, HQ, website, up to 3 recent news items with dates and links, "Why it matters to you", and source links.
  - Not researched yet → button "Research company".
  - Nothing found → "No reliable information found."
- **Follow up** card:
  - Segmented **Quick** (WhatsApp, 2 lines) · **Considered** (with a hook) · **Formal** (email and deck).
  - An editable textarea (plus a Subject field for Formal). Edits auto-save.
  - Adjust buttons: Shorter · Warmer · More formal · Arabic · English.
  - Send buttons:
    - WhatsApp: opens `https://wa.me/<digits>?text=…` in a new tab.
    - Email: `mailto:` with subject and body.
    - LinkedIn: copies the text, then opens their profile or a people search.
    - Copy.
  - Helper: "Nothing is sent until you press send in WhatsApp, Mail or LinkedIn. Replace any [link] before sending."
  - On send: log the activity and set the next follow-up date by temperature (Hot +2 working days, Warm +4, Cool +7), skipping weekends by country. UAE and Other: Sat–Sun off. KSA, Qatar, Bahrain, Kuwait, Oman: Fri–Sat off.
- **Status:** Open · Replied · Meeting booked · Not now · Closed, plus an activity log and a notes field.
- **Contact details** (collapsible, editable): name, title, company, email, phone, LinkedIn, website, country.
- Actions: Save to phone contacts (.vcf), Delete (with confirmation).

### 1.6 Import
- For contacts scanned in the official GITEX app, other event apps, a CRM or a spreadsheet.
- Upload .xlsx or .csv, parsed in the browser (SheetJS):
  - Detect the header row; it may be below a title row.
  - Auto-map columns: first/last/full name, email, phone or mobile, company, job title, country, LinkedIn, website, notes, rating, date scanned.
  - Show a mapping table with dropdowns the user can correct.
- Dedupe within the file and against existing leads by email, phone (last 9 digits) or name + company. For existing leads, fill only empty fields; never overwrite.
- A rating column ("hot/high/A/3" → Hot, and so on) becomes the suggested temperature.
- Checkbox: "Research each company and draft messages now (uses your lead allowance)". Imported leads count toward the 100.

### 1.7 Export
- **CSV for your CRM.** Columns: First Name, Last Name, Email, Phone Number, Job Title, Company Name, Website URL, Country/Region, LinkedIn, Lead Status, Temperature, Relationship, Their Words, Conversation Summary, I Promised, Promise Delivered, They Promised, Next Step, Company Notes, Last Contacted, Next Follow-up, Messages Sent, Event, Captured At, My Notes.
  - UTF-8 with a BOM, so Arabic opens correctly in Excel.
  - Split names so Arabic particles stay in the surname: "Sara Al Mansoori" → First "Sara", Last "Al Mansoori". Handle al, el, bin, bint, ibn, abu, abdul.
  - Guard against formula injection, except in phone numbers.
- **All contacts as a .vcf file.**

### 1.8 Settings
- Profile (the onboarding fields).
- **Plan and usage:** meter "63 of 100 free leads used", current plan, Upgrade or Manage billing.
- **Data:**
  - Export everything.
  - Delete account and all data. This deletes rows and storage files and is irreversible.
  - Where data is stored.

### 1.9 Upgrade sheet
- Free: 100 leads.
- **Event Pass:** one-time, 30 days of unlimited leads. **[PRICE TBD]**
- **Pro:** monthly, unlimited. **[PRICE TBD]**
- Plain comparison list, one primary button per plan, "Payments handled securely by [Paddle/Stripe]."

### 1.10 Admin (good&found only)
- Route `/admin`, visible only to emails listed in an `ADMIN_EMAILS` secret.
- Totals and a daily chart:
  - Sign-ups
  - Weekly active users
  - Leads captured
  - Leads processed
  - Messages sent, split by channel: WhatsApp, email, LinkedIn
  - Exports
  - Upgrades, and revenue if available
- Users table: email, company, sign-up date, leads used, plan, last active.
- This is G&F's adoption analytics. Never show users' lead contents to admins.

### 1.11 Public pages
- `/privacy` and `/terms`: plain-language drafts covering what is collected, why, processors (Lovable Cloud, AI provider, research provider, payment provider), retention, export, deletion, and contact. Mark them "Draft: to be reviewed by counsel".

---

## 2. Data model (Lovable Cloud / Postgres, row-level security on every table)

```
profiles      id (= auth.users.id) · name · role · company · one_liner · deck_url · calendar_url · event
              · country · language · plan ('free'|'event_pass'|'pro') · plan_expires_at · created_at
leads         id · user_id · created_at · source ('capture'|'import') · stage ('queued'|'processing'|'ready'|'failed')
              · error · person jsonb {name,name_ar,title,company,email,phone,linkedin,website,city,country}
              · conversation jsonb {summary,their_words,i_promised,they_promised,next_step,where_met}
              · research jsonb {found,one_liner,industry,size,hq,website,recent_news[],relevance,talking_point,sources[]}
              · suggestion jsonb {temperature,type,reason} · temperature · rel_type · status (default 'open')
              · next_follow_up date · promise_done bool · notes · drafts jsonb {quick,considered,formal_subject,formal_body}
              · edits jsonb · transcript · typed_note · qr jsonb[] · counted bool (counts toward the free limit)
lead_media    id · lead_id · user_id · kind ('card_front'|'card_back'|'audio') · path (private storage bucket 'captures')
activity      id · lead_id · user_id · at · kind ('sent'|'status'|'promise'|'import'|'note') · detail
events        id · user_id · at · name ('signup'|'capture'|'processed'|'send_whatsapp'|'send_email'|'send_linkedin'|'export'|'import'|'upgrade') · meta jsonb
```
- RLS: users can select, insert, update and delete only rows where `user_id = auth.uid()`. `events` are insert-only for users and readable by admins through a security-definer function.
- **Free-limit enforcement on the server:**
  - The processing edge function counts the user's `counted = true` leads. If the count is 100 or more and the plan isn't active, it returns 402 and doesn't process. Never rely on the client alone.
  - A lead counts once, when it is first processed.

## 3. Processing (edge function `process-lead`)
1. Load the lead and its media (signed URLs).
2. **Extract:** one multimodal call to the built-in AI with the card image(s), the voice-note audio and the typed note, using the extract prompt in `03-ai-prompts.md`. Expect JSON.
   - If the model can't take audio, transcribe first with a model that can, or fall back: ask the user to dictate into the note field.
3. **Merge:** contact fields the user already confirmed (imports, edits) win. Email and phone from a vCard QR win over text read from the card.
4. **Research:** if a company or website exists, call the web-research provider (Perplexity connector recommended) with the research prompt. Keep the source URLs. On failure, set `research = {found:false}`; don't fail the lead.
5. **Draft:** one call with the draft prompt, giving quick, considered and formal versions.
6. Set `stage = 'ready'` and log the `processed` event.

Redraft (`redraft` edge function): Shorter / Warmer / More formal / Arabic / English, using the tweak prompt.

## 4. Payments
- Use Lovable built-in payments; let Lovable recommend Paddle or Stripe for a UAE seller.
- Products: Event Pass (one-time; sets `plan='event_pass'` and `plan_expires_at = now() + 30 days`) and Pro (subscription; `plan='pro'` while active).
- Webhook updates `profiles`. Add a customer portal link in Settings for Pro.

## 5. Non-functional
- Installable PWA (manifest, icons, offline shell, Add to Home Screen hint on iOS).
- Performance: the capture screen is interactive in under 2 seconds on 4G, and Save responds instantly because processing is asynchronous.
- Accessibility: real buttons and labels, 4.5:1 contrast, visible focus, 44px targets.
- No third-party analytics scripts. Use the `events` table only.
