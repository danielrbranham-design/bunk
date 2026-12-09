# Bunk

Fair room picks for group trips. Everyone privately says what each room is worth to them; Bunk assigns rooms and prices so nobody would want to swap — and shows each person the proof.

**Status: Milestone 1 — pass-the-phone prototype, plus "Start from your Airbnb link".**
Live (GitHub Pages): https://danielrbranham-design.github.io/bunk/ — the Airbnb link reader needs Cloudflare Pages (below);
on GitHub Pages the app falls back to "How many bedrooms?".

`SPEC.md` is the source of truth for scope, the engine and the milestones.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # engine tests: spec T1–T6 + a 1,000-trip stress test
npm run check:deno     # runs the engine under Deno, as the Supabase Edge Function will
npm run build:pages    # production build for GitHub Pages (/bunk/)
```

End-to-end check in a phone-sized browser (needs Playwright + Chromium):

```bash
npm run build:pages
BASE_PATH=/bunk/ npx vite preview --port 4173 &
node tools/e2e.cjs http://localhost:4173/bunk/ e2e-shots
```

## Layout

| Path | What |
|---|---|
| `supabase/functions/_shared/engine/` | The fairness engine (pure TypeScript, no I/O). Shared with the future `solve` Edge Function. |
| `tests/` | Vitest tests. `engine.test.ts` holds the spec's hand-checked numbers — don't edit them. |
| `src/lib/` | Trip model, money formatting, local (M1) storage, photo shrinking, share text |
| `src/components/` | Setup editors, bid form, waiting list, reveal cards / proof / share card — reused in M2+ |
| `src/screens/` | Home and the pass-the-phone flow (`/play/setup` → `/play/bid` → `/play/result`) |
| `.github/workflows/pages.yml` | Test → Deno check → build → deploy to GitHub Pages on every push to `main` |

## Airbnb link → bedrooms

`functions/api/preview.ts` (a Cloudflare Pages Function, free plan) reads **only the link-preview info** Airbnb publishes
for chat apps (Open Graph tags and the page title): listing name, place, bedroom/bed/bath counts and the cover photo.
It only fetches Airbnb domains (and Airbnb share-link redirects), caches results for a day, and never stores anything.
Airbnb has no public API and its terms prohibit scraping, so per-room photos are not read; the organizer picks them from
the camera roll in one go ("Add room photos"). If the read fails, the app asks for the bedroom count instead.

### Hosting on Cloudflare Pages (turns the link reader on)

1. dash.cloudflare.com → sign in (free plan, no card).
2. Workers & Pages → Create → Pages → Connect to Git → GitHub → allow access to the `bunk` repo.
3. Build command `npm run build`, build output directory `dist`, production branch `main`. Save and Deploy.
4. Every push to `main` then deploys automatically. Unknown paths fall back to the app (Pages' single-page-app mode,
   because `dist` has no `404.html`), so no `_redirects` file is needed — and none is used, so it can't shadow `/api`.

## How the engine works

1. **Rooms:** the assignment that maximizes the sum of everyone's numbers (Hungarian algorithm). Ties go to earlier parties / earlier spaces, so the same input always gives the same answer.
2. **Prices (fair prices mode):** a linear program (`javascript-lp-solver`) finds prices that add up to the total, where nobody would rather have another space at its price, and the smallest per-person "keep" is as large as possible. If that's impossible with every price ≥ $0, it allows a negative price and says so.
3. **Whole cents:** prices are rounded so they add up exactly. Rounding is done so it doesn't create a 1¢ envy; if it would, the engine searches for whole-cent prices with zero envy. A 1¢ difference remains only when whole cents make a perfect split impossible (e.g. two identical rooms and an odd total) — the proof screen labels it.
4. **Even split mode:** same rooms, everyone pays the same per person.
5. **Flags:** budget-limit conflicts, negative price, and "the group's numbers add up to less than the total".
