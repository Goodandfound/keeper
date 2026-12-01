# Keeper: launch QA checklist (real phones, before 4 Dec)

Test on **one iPhone (Safari) and one Android (Chrome)**, both installed to the home screen.

## Capture
- [ ] A real card photo with a 20-second voice note: name, company, email and phone come out correctly.
- [ ] A bilingual card (with an Arabic back): the Arabic name lands in name_ar and the English spelling is kept.
- [ ] A GITEX badge photo: the printed name, company and country are read.
- [ ] A digital business card QR (Blinq, Popl or similar) and a LinkedIn QR are read.
- [ ] Airplane mode: capture 2 people, turn the network back on, and both process automatically.
- [ ] Typed-note only (no photo): it works.
- [ ] Mic permission denied: you see a clear message and the typed note opens.

## Processing and quality
- [ ] A lead is ready within about 30 seconds on 4G.
- [ ] Company research shows real sources. A made-up company returns "No reliable information found".
- [ ] Drafts quote their words, include the promise with [link], and contain none of the banned phrases.
- [ ] Arabic and Shorter adjustments work.
- [ ] Record the AI cost per lead from Lovable's AI usage dashboard: **$____ per lead**. Use it to set prices.

## Follow-up
- [ ] WhatsApp opens the right chat with the text in it, and the Keeper app is still open when you come back.
- [ ] Email opens Mail with the subject and body.
- [ ] The next follow-up date skips the right weekend for a KSA contact (Fri–Sat) and a UAE contact (Sat–Sun).
- [ ] "Follow up today" and the badge count are correct.

## Import and export
- [ ] A real GITEX app export imports correctly. Check the column matches and the duplicate merge.
- [ ] The CSV opens in Excel with Arabic intact and imports into HubSpot (or your CRM) with names split correctly.
- [ ] The .vcf adds contacts on the iPhone.

## Limits and payments
- [ ] Lead 101 on the free plan opens the Upgrade sheet, and the capture is kept.
- [ ] Event Pass test purchase (test mode) unlocks capturing, and queued captures then process.
- [ ] The server rejects processing over the limit even if the client is bypassed.

## Trust and admin
- [ ] Privacy and Terms pages are reachable from sign-in and Settings.
- [ ] Export everything works. Delete account removes all data and signs you out.
- [ ] /admin is visible only to good&found emails and shows counts, not lead contents.
- [ ] Every screen passes the "doesn't look AI-made" check: no gradients, glows, emoji or sparkles.
- [ ] Custom domain keeper.goodandfound.com loads over HTTPS, with no Lovable badge.
