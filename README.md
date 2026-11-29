# Keeper by good&found

**Every conversation worth keeping.** Card photo + voice note in, personalised follow-up out.
A phone app for event networking (built for GITEX Global 2026) that turns every conversation into a lead you can actually follow up on.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FGoodandfound%2Fkeeper&env=OPENAI_API_KEY,APP_PASSCODE&envDescription=Your%20OpenAI%20API%20key%2C%20and%20a%20passcode%20so%20only%20you%20can%20use%20your%20copy&project-name=keeper&repository-name=keeper)

## What it does

1. **Capture, 20 seconds on the floor.** Photograph the card (front, plus the back or a badge), then tap to record a voice note: who they are, what they need in their own words, what you promised, what they promised, the next step. It works offline and uploads when you're back online.
   - **GITEX badges and QR codes:** photograph a badge and its printed name, company and country are read. QR codes are read straight from the photo: vCards, digital business cards (Blinq, Popl, HiHello and similar, whose page is read during processing) and LinkedIn profiles. GITEX badge QR codes usually hold only an ID, so the printed text is used.
   - **Import from the GITEX app:** scanned badges in the official app? Export them as Excel or CSV and upload under **Leads → Import**. Columns are matched automatically (you can correct them). People you already captured are merged rather than duplicated, and missing details are filled in without overwriting anything. Then tap **+ Voice note or photo** on anyone you remember well, so their follow-up quotes what they said. Works with exports from other event apps, CRMs and spreadsheets too.
2. **A list that builds itself.** For each person it reads the card (including an Arabic side), transcribes the note, and pulls out the contact details, their words, promises and next step.
3. **Company research.** It looks the company up on the web: what it does, size, HQ, recent news, why it matters to you, and one talking point. Every fact links to its source, and it says "not found" rather than guessing.
4. **Scoring is one tap.** Hot, Warm or Cool, plus Buyer, Partner, Investor, Talent or Other. The AI suggests; you decide.
5. **Three ways to follow up, always edited by you:**
   - **Quick:** a two-line WhatsApp message.
   - **Considered:** their words plus a fact about their company, and one clear ask.
   - **Formal:** an email with your deck or profile link and your booking link.

   Buttons adjust the draft: *Shorter, Warmer, More formal, Arabic, English*. Nothing is sent until you press send in WhatsApp, your mail app or LinkedIn.
6. **Track and hand off.** Statuses (Replied, Meeting booked and so on), a tick box for each promise, next follow-up dates that respect Gulf weekends (UAE Sat–Sun; KSA, Qatar, Bahrain, Kuwait and Oman Fri–Sat), then export a **CSV for HubSpot, Salesforce, Zoho or Pipedrive**, or save contacts straight to your phone (.vcf).

## Deploy your own (about 5 minutes)

You need a free [Vercel](https://vercel.com) account and an [OpenAI API key](https://platform.openai.com/api-keys). You pay OpenAI directly for your own usage.

1. Click **Deploy with Vercel** above. It copies this repo into your GitHub and deploys it.
2. When asked, enter:
   - `OPENAI_API_KEY`: your key
   - `APP_PASSCODE`: any passcode, so strangers can't use your key
3. Open your new URL **on your phone**:
   - iPhone: in Safari, Share → *Add to Home Screen*
   - Android: in Chrome, ⋮ → *Install app*
4. Open **You** (the settings tab). Add your name, company, one-liner, deck link and booking link, plus the passcode. Tap **Test connection**.
5. Do one test capture before the event.

**Custom domain (optional):** Vercel → your project → Settings → Domains → add for example `leads.yourcompany.com`, then add the CNAME record Vercel shows you at your DNS provider.

### Optional settings (Vercel → Settings → Environment Variables)

| Variable | Default | Use |
|---|---|---|
| `OPENAI_MODEL` | `gpt-4.1-mini` | Reads cards and writes messages. Needs vision and JSON support |
| `OPENAI_RESEARCH_MODEL` | same as above | Company research. Needs the Responses API web search tool |
| `OPENAI_TRANSCRIBE_MODEL` | `gpt-4o-mini-transcribe` | Voice notes. Use `whisper-1` if your account lacks it |

**Cost:** each conversation makes up to four OpenAI calls: transcription, card and note reading, web research, and drafting. Each Shorter/Warmer/Arabic tap is one more small call. Check [OpenAI pricing](https://openai.com/api/pricing) for current rates; the web search call is the most expensive part.

## Privacy

- **Your leads live only on your phone** (the browser's IndexedDB). There is no database and no account.
- The `/api` functions run in **your** Vercel project with **your** OpenAI key. They process each request and store nothing.
- Use **You → Download backup** regularly. Clearing browser data deletes your leads.
- Company research covers the **company**, not the person's private life.
- If you're in the UAE, these are one-to-one follow-ups with people you met. Don't add them to newsletters without consent (UAE PDPL).

## Limits (v1)

- One phone, one person: no team sync yet. Each teammate deploys or uses their own copy and exports a CSV.
- No reply detection. Mark *Replied* yourself, so the "Follow up today" list stays accurate.
- WhatsApp and email open with the message ready. They are never sent automatically.
- QR reading uses the phone's built-in reader where available (Android Chrome), otherwise jsQR, loaded once from jsDelivr and then cached for offline use. The column names in GITEX app exports weren't verified against a real export; check the column matches on the import screen.

## Run locally

```bash
node test/dev-server.mjs serve   # http://localhost:8787, real API handlers with OpenAI mocked (passcode: gitex)
python3 test/e2e.py              # headless end-to-end test (needs Playwright + Chrome)
python3 test/e2e2.py             # QR parsing, GITEX Excel/CSV import, merge, add-context
```

## Structure

```
public/   index.html, app.js, gitex.js (QR + Excel/CSV import), styles.css, sw.js (offline), manifest + icons
api/      extract.js (card + voice → lead), enrich.js (web research), draft.js (messages + tweaks), health.js, _lib.js
```

MIT licensed. Made by **good&found**: we help B2B companies in the Gulf grow pipeline.
