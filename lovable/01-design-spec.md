# Keeper: design spec

**Goal: Keeper must look like a calm, professional business tool, in the same family as Linear, Attio, Stripe Dashboard or Notion. It must not look AI-generated.** People trust it with their business contacts. Plain, precise and quiet beats flashy.

## 1. Never do this
- No gradients anywhere: buttons, headers, backgrounds or text.
- No glows, blurred blobs, glassmorphism or frosted panels.
- No purple or violet. No neon.
- No sparkle or magic-wand icons, no "AI-powered" or "✨" labels, no robot imagery.
- No emoji in the UI.
- No large drop shadows. No floating, glowing round buttons.
- No pill shapes on everything. Pills are only for small status badges.
- No centred marketing-style heroes inside the app. No headings over 30px on working screens.
- No placeholder or lorem text, no "Coming soon", no fake testimonials or stats.
- No exclamation marks in UI copy.

## 2. Colour tokens

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#F7F7F8` | App background |
| `--surface` | `#FFFFFF` | Cards, sheets, inputs, bars |
| `--surface-2` | `#F2F2F5` | Hover rows, segmented-control track, subtle fills |
| `--border` | `#E4E4E9` | All 1px borders and dividers |
| `--border-strong` | `#D1D1D8` | Input borders, focused rows |
| `--text` | `#0B0B0F` | Primary text |
| `--text-2` | `#5F6170` | Secondary text, labels |
| `--text-3` | `#8A8C99` | Placeholders, meta, disabled |
| `--accent` | `#171BA0` | good&found blue: primary buttons, active tab, links, focus ring, "Hot" |
| `--accent-hover` | `#12158A` | Primary hover / pressed |
| `--accent-soft` | `#EEF0FB` | Selected row tint, info boxes, quote blocks |
| `--success` | `#13804B` | Success text and icons. WhatsApp button background `#128C4A` |
| `--warning` | `#9A5B00` on `#FFF4DB` | "Warm" badge, promise reminders |
| `--danger` | `#B42318` on `#FEF0EE` | Errors, delete |
| `--neutral-badge` | `#4A4C59` on `#EEEFF3` | "Cool" badge, neutral tags |

The blue is the only strong colour. If a screen has more than one large blue area, reduce it.

## 3. Typography
- **Inter** for everything (Google Fonts, weights 400, 500, 600). Enable `font-feature-settings: "cv11", "ss01"` and use `tabular-nums` for numbers and dates.
- Wordmark only: "good&found" in **Source Serif 4** 500, as in "Keeper by good&found" in the top bar and on the sign-in page.

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| Page title | 22 / 28 (24 / 30 on desktop) | 600, tracking −0.01em | One per screen |
| Section title | 15 / 20 | 600 | Card headers |
| Body | 15 / 22 | 400 | Default text |
| Body strong | 15 / 22 | 500 | Names in lists |
| Small | 13 / 18 | 400 | Meta, helper text |
| Label | 12 / 16 | 500, `--text-2` | Form labels. Sentence case, never all caps |
| Stat number | 22 / 28 | 600, tabular | Counters |

## 4. Shape, space, depth
- 4px spacing grid. Screen padding 16px on mobile, 24–32px on desktop.
- Radius: 8px for buttons, inputs and small cards; 12px for cards and sheets; 999px only for badges.
- Borders, not shadows. Cards: 1px `--border`, no shadow. Bottom sheets and menus get one soft shadow: `0 8px 24px rgba(11,11,15,.08)`.
- Touch targets at least 44px tall. Inputs 44px tall, 16px font so iOS doesn't zoom.
- Icons: **Lucide** only, 1.5 stroke, 18px in rows and 20px in the tab bar, coloured `--text-2` (`--accent` when active).
- Motion: 150ms ease-out fades and slides only. Respect `prefers-reduced-motion`.

## 5. Components
- **Primary button:** `--accent` background, white text, 8px radius, 44px tall, 600 weight. One primary button per screen.
- **Secondary button:** white, 1px `--border-strong`, `--text`.
- **Ghost button:** text only, `--accent`.
- **Destructive:** white with `--danger` text and border. Confirm in a dialog.
- **Input:** white, 1px `--border-strong`, 8px radius, focus ring 2px `--accent` at 30% plus the border turns `--accent`. The label always sits above the field, never only as a placeholder.
- **Segmented control** (Hot / Warm / Cool; Quick / Considered / Formal): `--surface-2` track, the selected segment is white with a 1px border and `--text`. For temperature, the selected segment also shows a small 8px colour dot.
- **Badges:** 12px / 500, 2px 8px padding, 999px radius:
  - Hot: `--accent` background, white text
  - Warm: warning colours
  - Cool: neutral colours
  - Status: neutral colours
- **List row:**
  - 64px tall: a 36px avatar square with 8px radius, `--surface-2` fill and initials in `--text-2`; then name (body strong) over company · title (small, `--text-2`); then a badge on the right.
  - Rows are separated by a 1px divider inside one bordered card, not separate floating cards.
- **Stat strip:** 3–4 small boxes in one bordered card, each with a label (small, `--text-2`) over a number (stat number). No coloured backgrounds.
- **Quote block** (their words): `--accent-soft` background, 3px left border in `--accent`, body text in `--text`, normal style (not italic).
- **Empty states:** a plain Lucide icon at 24px in `--text-3`, one sentence saying what goes here, one action. No illustrations.
- **Loading:** skeleton rows in `--surface-2`. Spinners only inside buttons.
- **Toasts:** bottom, `--text` background, white text, 8px radius, 3 seconds.

## 6. Layout
- **Mobile (default, 390px):**
  - Top bar: 56px, white, 1px bottom border, "Keeper" (600, 17px) and "by good&found" (serif wordmark, 13px, `--text-2`) on the left, the page action on the right.
  - Bottom tab bar: 64px plus safe area, white, 1px top border, three items: **Leads · Capture · Settings**. Capture is a normal tab with a "+" icon in a 36px `--accent` square with 8px radius. It is not floating and has no glow.
- **Desktop (1024px and up):**
  - A 240px left sidebar (white, 1px border) holding the wordmark, nav (Leads, Capture, Import, Export, Settings), and the plan usage meter at the bottom.
  - Content max width 1120px.
  - The lead list and lead detail sit side by side, list 380px.
- Content, not chrome: no coloured header blocks. The page title sits on the grey background, then content cards.

## 7. Voice and copy
- Plain, specific and calm. Sentence case everywhere. Second person ("your leads").
- Describe AI work by its result, not its technology:
  - "Drafted from your note", not "AI-generated".
  - "Found online · 3 sources", not "AI research".
- Every researched fact links to its source. When nothing is found, say "No reliable information found" and never guess.
- Numbers and dates in a consistent format: "Tue 9 Dec", "14:30", "63 of 100 free leads used".
- Errors say what happened and what to do: "Couldn't read the card photo. Retake it in better light, or type the name."

## 8. Trust signals (must exist)
- Sign-in page: one line under the button reading "Your leads are private to you. Export or delete them anytime." Links to Privacy and Terms.
- Settings → Data:
  - "Export everything (CSV)" and "Delete my account and all data", with confirmation.
  - A line saying where data is stored (Lovable Cloud region).
- Footer on sign-in and public pages: "© good&found" · Privacy · Terms · support email.
- Clear plan meter at all times in Settings, and in the sidebar on desktop: "63 of 100 free leads used".
