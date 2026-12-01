# Keeper by good&found: Lovable build pack

How to build **Keeper** as a hosted product on Lovable. Users open keeper.goodandfound.com, sign in, and capture leads. The first 100 leads are free, after which they pay.

The repo root holds a working, tested reference version of Keeper (`/public`, `/api`). Lovable should use it as the **source of truth for logic and AI prompts**, but not for visuals or architecture.

## Files

| File | What it is |
|---|---|
| `01-design-spec.md` | The visual system. Paste it with prompt 1, and again whenever Lovable drifts. |
| `02-product-spec.md` | Screens, data model, rules, pricing, analytics. |
| `03-ai-prompts.md` | The exact AI instructions for reading cards, research and drafting, already tested. |
| `04-build-prompts.md` | **The 10 prompts to paste into Lovable, in order.** |
| `05-qa-checklist.md` | What to test on a real phone before launch. |

## How to use it

1. Create a Lovable workspace on **Pro** (needed for a custom domain and removing the badge).
2. Start a new project. Paste **Prompt 1** from `04-build-prompts.md`, wait for it to finish, check the result, and only then paste Prompt 2. One stage at a time.
3. After each stage, test on your phone. If something looks off, paste the **"Design reset"** prompt from the end of `04-build-prompts.md`.
4. Connect the domain: Lovable → Project settings → Domains → `keeper.goodandfound.com`. Add the CNAME Lovable shows in GoDaddy.

## Rules for everyone working on this

- Never paste API keys into the Lovable chat. Use its secrets / connector forms.
- Keep the visual style plain: if a screen looks "AI-made" (gradients, glows, sparkles, emoji), it is wrong.
- Users' contacts are personal data. The privacy page, export and delete features are part of the product, not extras.
