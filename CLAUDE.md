# Bunk — notes for Claude

Read `SPEC.md` first: it is the source of truth. Follow its section 0 rules ($0 stack, one milestone at a time, tests first, never edit the T1–T6 expected numbers without asking Daniel).

- Repo is public: no secrets, personal data or real trip data in code, tests or docs.
- Pushing to `main` deploys to GitHub Pages (M1). Run before pushing: `npm test`, `npm run check:deno`, `npx tsc -b`, and the e2e (`README.md`).
- The engine lives in `supabase/functions/_shared/engine/` and must stay Deno-compatible: relative imports with `.ts` extensions, no Node APIs, bare `javascript-lp-solver` import (mapped to `npm:` in `supabase/functions/deno.json`).
- Don't statically import `engine/index.ts` from UI code that loads on first paint — it's lazy-loaded on reveal (import constants from `validate.ts`).
- UI words: "space" (bedroom, couch, air mattress), "party" = a person or couple, "numbers" for bids. Plain English, big tap targets, 16px+ inputs.
- Current milestone: **M1 done → waiting on Daniel's phone test** before starting M2.
