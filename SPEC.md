# Bunk — Build Spec (v1)

> Fair room picks for group trips. Everyone privately says what each room is worth to them; Bunk assigns rooms and prices so nobody would want to swap — and shows each person the proof.

Owner: Daniel. Builder: Claude Code. Target: working v1 in two weekends.

---

## 0. Rules for Claude Code (read first, follow always)

1. **$0 to run.** Do not add any paid service, paid tier, or anything that needs a credit card. The stack below was checked against current free-tier terms. If you think something needs to be paid, stop and say why, citing the provider's docs, and give at least one free alternative.
2. **No "can't be done" without proof.** Before telling Daniel something is impossible, blocked, or required, check the actual docs or try it. If a limit is real, cite it and offer the best free workaround.
3. **Web app only.** No native app, no App Store. It must work great in iPhone Safari and Android Chrome, opened from a text-message link, with no account and no install.
4. **One milestone at a time.** Build the milestone, run its tests, then STOP and tell Daniel exactly how to test it on his phone (a short checklist). Do not start the next milestone until he says it passed.
5. **Engine first, tests first.** The fairness engine is the product. Write its tests before the code, and never change a test's expected numbers to make it pass without asking Daniel.
6. **Secrets.** Never commit keys. `.env.local` stays in `.gitignore`. The Supabase service-role key only lives in Supabase function secrets, never in frontend code.
7. **Explain setup clicks plainly.** When Daniel has to do something in a dashboard (Supabase, Cloudflare, GitHub), give numbered click-by-click steps. Dashboards change, so if a label doesn't match, tell him what to look for instead.
8. Keep v1 scope tight. If you're tempted to add something from section 7, don't.

---

## 1. Stack (all free, commercial use allowed)

| Layer | Choice | Why |
|---|---|---|
| Frontend | Vite + React + TypeScript + Tailwind + React Router | Static SPA, fast on phones, hosts anywhere for free |
| Database / API | Supabase (Postgres, Row Level Security, RPC functions) | Free tier allows commercial use |
| Live updates | Supabase Realtime | Waiting room + reveal update live |
| Server logic | Supabase Edge Function `solve` (Deno) | Runs the fairness engine server-side so bids stay private |
| Photos | Supabase Storage, compressed in-browser to ~200 KB before upload | Stays well inside free storage |
| Hosting | M1 prototype: GitHub Pages (no extra account). M2 onward: Cloudflare Pages, connected to GitHub, auto-deploy on push | Free, static requests unlimited, commercial OK |
| Tests | Vitest | Engine unit tests |
| LP solver | Pure-JS LP library that runs in both Node and Deno (e.g. `javascript-lp-solver`, imported in Deno via `npm:`). Verify it works in the Edge Function in Milestone 1; if not, pick another pure-JS/WASM solver and tell Daniel. | Needed for fair prices |

**Not Vercel:** its free Hobby plan is non-commercial only. Cloudflare Pages avoids that.

**Known free-tier gotcha:** Supabase pauses free projects after ~1 week of low activity. Fix in Milestone 6: a free daily GitHub Actions job that makes one lightweight API call.

SPA routing on Cloudflare Pages: add `public/_redirects` with `/* /index.html 200`.

---

## 2. Core concepts

- **Trip:** one rental, one total price (whole stay, in cents), one organizer.
- **Space:** something one party gets: a bedroom, a specific bed in a shared room, a couch, an air mattress. `capacity` is 1 or 2 (2 = a couple can take it).
- **Party:** a solo person (size 1) or a couple (size 2). Couples act as one bidder.
- **Rule:** number of spaces must equal number of parties before bidding opens. The setup screen enforces this ("You have 7 parties and 6 spaces — add a couch or air mattress?").
- **Bid:** for each space it can take, the party enters the **most they'd pay for that space for the whole trip**. Helper text shows the even per-person share as an anchor. Optional **budget cap** (max total they can pay).
- **Modes:**
  - `fair_price` (default): rooms AND prices set by the engine.
  - `equal_split`: everyone pays the same per person; engine only decides who gets which room (maximizes total happiness). This is for groups that refuse to pay different amounts.

---

## 3. The fairness engine (`supabase/functions/_shared/engine/`)

Pure TypeScript, no I/O. Imported by the `solve` Edge Function and by Vitest tests. All money in integer cents internally; round only at output and make sure prices sum exactly to the total (put rounding remainder on the largest price).

### Inputs
```
total: number                 // cents
spaces: { id, capacity }[]    // n spaces
parties: { id, size, capCents? }[]   // n parties
bids: { partyId, spaceId, wtpCents }[]   // only for allowed pairs
mode: 'fair_price' | 'equal_split'
```
A pair (party, space) is **allowed** if `party.size <= space.capacity`. Every party must bid on every allowed space.

### Step 1 — Assignment
Find the assignment σ (party → space, one-to-one) that maximizes total bids Σ wtp. Disallowed pairs = −∞. Use the Hungarian algorithm (n ≤ 20). Ties: break deterministically by party creation order, then space sort order.

### Step 2 — Prices (`fair_price` mode)
Solve this linear program. Variables: price `p_j` for each space, and `t` (free sign).

```
maximize t
subject to
  Σ_j p_j = total
  for each party i, each allowed space k ≠ σ(i):      // envy-free
      wtp[i][σ(i)] − p[σ(i)]  ≥  wtp[i][k] − p[k]
  for each party i:                                     // maximin, weighted per person
      wtp[i][σ(i)] − p[σ(i)]  ≥  size_i · t
  p_j ≥ 0
```
Use variable substitution for free-sign `t` if the solver requires non-negative variables.

- If infeasible with `p_j ≥ 0`: re-solve without it, and return `flags.negativePrice = true` (someone gets paid to take a space). The UI shows this plainly.
- **Budget caps (v1):** do NOT put caps in the LP. After solving, for any party whose price > cap, return `flags.capConflicts = [{partyId, price, cap}]`. The organizer sees "Sam's cap is $400; the fair price for his room is $455" and can adjust or reveal anyway.
- If Σ (assigned wtp) < total, set `flags.groupValuesBelowPrice = true`. Still return the solution.

### Step 2 — Prices (`equal_split` mode)
Each party pays `total × size_i / totalPeople`. No LP.

### Output (per party)
```
{ partyId, spaceId, priceCents, surplusCents,      // surplus = wtp − price
  proof: [{ spaceId, priceCents, yourWtpCents, wouldBeSurplusCents }] }   // every other allowed space
```
The proof is what the reveal screen shows: "Jake's room costs $560. You said it's worth $700 to you → you'd keep $140. Your room keeps you $237."

### Required tests (expected values are hand-checked — do not edit them)

**T1 — basic three-way.** total $3,000. Spaces A, B, C (capacity 1). Solo bids:
- Alice: A 1500, B 1000, C 500
- Bob: A 1000, B 1200, C 800
- Cara: A 900, B 900, C 1200

Expect: Alice→A $1,200, Bob→B $900, Cara→C $900. Every surplus = $300. No envy.

**T2 — couple + weighting.** total $2,400. Spaces M (capacity 2), B1, B2 (capacity 1). Bids:
- Jen+Mike (size 2): M 1800 (only allowed space)
- Sam: M 900, B1 800, B2 700
- Pat: M 800, B1 700, B2 750

Expect: couple→M $1,325; Sam→B1 $562.50; Pat→B2 $512.50. Sum $2,400. Surpluses: couple $475 (= 2 × $237.50), Sam $237.50, Pat $237.50. Check: Sam would keep $187.50 in B2 (less than $237.50) → no envy. Pat would keep $137.50 in B1 → no envy.

**T3 — envy-free property test.** 200 random instances (n = 2..10, random sizes/capacities that stay feasible, random bids). For each: prices sum exactly to total, no party envies any allowed space (allow 1 cent tolerance), and the assignment is welfare-maximizing (check against brute force for n ≤ 7).

**T4 — cap conflict.** T1 with Alice cap $1,000 → same answer, `capConflicts` contains Alice ($1,200 vs $1,000).

**T5 — equal_split.** T2 inputs in equal_split mode → same rooms as T2 (welfare-max), prices $600 per person: couple $1,200, Sam $600, Pat $600.

**T6 — validation.** Mismatched counts, a couple with no capacity-2 space, missing bids → clear typed errors, no crash.

---

## 4. Screens (mobile-first, one-hand use)

1. **Home** `/` — one sentence pitch, "Start a trip" button, tiny "how it works" (3 steps).
2. **Create trip** `/new` — trip name, total price, mode toggle (Fair prices / Even split). Creates the trip and lands on the organizer page. The organizer's secret link is shown once with "Save this link — it's your admin key" and a copy button; also kept in localStorage.
3. **Organizer setup** `/t/:slug/admin#key` — two lists:
   - Spaces: name, optional note ("king bed, own bathroom"), photo from camera roll, "fits a couple" toggle. Drag to reorder.
   - People: names; "couple" toggle adds a partner name.
   - Live counter: "7 parties · 7 spaces ✓". "Open bidding" button is disabled until counts match.
   - After opening: "Copy invite link" (native share sheet on phones).
4. **Join** `/t/:slug` — trip name + room photo strip; "Who are you?" list of names. Tapping a name claims it (sets a party token in localStorage + URL). Already-claimed names are greyed out. Organizer can reset a claim.
5. **Bid** `/t/:slug/bid` — one card per allowed space (photo, name, note) with a big number input: "Most you'd pay for this, whole trip." Shows the even-share anchor. Optional budget cap. Submit. Editable until reveal.
6. **Waiting room** `/t/:slug/wait` — live list: who's submitted (✓) and who hasn't (no amounts shown). Organizer sees "Nudge" (copies a reminder text) and "Reveal" (enabled when everyone has submitted; organizer can force-reveal and drop no-shows only in v2 — v1 requires everyone).
7. **Reveal** `/t/:slug/result` — short animation, then each card: name → space → price. Tapping your own card shows your proof table. Flags shown plainly (cap conflicts, negative price, group valued below price).
8. **Share card** — a clean summary image/screen ("Lake House · 8 people · $3,200 · everyone in the room they'd pick at these prices") plus a "Copy for group chat" text block listing who pays what. Venmo usernames are out of scope; plain amounts only.

Design: big tap targets, no tiny tables on phones, works in iMessage's in-app browser. Use the `frontend-design` skill if available.

---

## 5. Data model (Supabase / Postgres)

```
trips
  id uuid pk, slug text unique (8-char, URL-safe), name text,
  total_cents int, mode text check in ('fair_price','equal_split'),
  status text check in ('setup','bidding','revealed') default 'setup',
  created_at, revealed_at

spaces
  id uuid pk, trip_id fk, name text, note text, photo_path text,
  capacity int check in (1,2), sort int

parties
  id uuid pk, trip_id fk, display_name text, partner_name text null,
  size int check in (1,2), claimed boolean default false,
  submitted_at timestamptz null, sort int

secrets            -- never readable by the client
  trip_id fk, kind text ('admin'|'party'), party_id fk null, token_hash text

bids               -- never readable by the client
  party_id fk, space_id fk, wtp_cents int, primary key (party_id, space_id)

party_caps         -- never readable by the client
  party_id pk fk, cap_cents int

results            -- readable only when trip.status = 'revealed'
  trip_id fk, party_id fk, space_id fk, price_cents int,
  surplus_cents int, proof jsonb
trip_flags
  trip_id pk fk, flags jsonb
```

**Security model (no accounts):**
- Tokens: 32 random bytes, base64url. Store only SHA-256 hashes in `secrets`.
- RLS: `trips`, `spaces`, `parties` are publicly readable (by slug). `secrets`, `bids`, `party_caps` have NO select policy. `results`/`trip_flags` readable only when the trip is revealed.
- All writes go through Postgres RPC functions (`security definer`) that check the token: `create_trip`, `admin_upsert_space`, `admin_upsert_party`, `admin_open_bidding`, `admin_reset_claim`, `claim_party`, `submit_bids`.
- Reveal: organizer calls Edge Function `solve` with the admin token. It verifies the token, loads bids with the service role, runs the engine, writes `results` + `trip_flags`, sets `status='revealed'`.
- Realtime: subscribe to `parties` (submitted_at, claimed) and `trips` (status) for the trip. Nothing secret lives in those tables.
- Storage: public bucket `space-photos`, uploads only through a signed upload URL issued by an admin RPC/function.

---

## 6. Milestones (each ends with a phone test)

**M1 — Feasibility prototype (GitHub only, no other accounts).** Goal: prove the engine works and the experience feels right before any backend exists.
- Scaffold repo (Vite React TS, Tailwind, Vitest). Build the engine + tests T1–T6 first. Confirm the LP library also runs under Deno (`deno run` a tiny script, or explain how you verified).
- Build a **pass-the-phone** version that runs 100% in the browser (no database, state in memory + localStorage):
  1. Setup screen: trip name, total, mode, spaces (name, note, "fits a couple"), parties (solo/couple). Same count check as the real app. Photos optional (local only).
  2. "Hand the phone to Alice" screen → Alice enters her bids privately → "Done, hand it back" screen hides her numbers → next person.
  3. Reveal screen + proof table + copy-for-group-chat text, exactly as specced for screens 7–8.
  4. A "Load T1" / "Load T2" button that fills in the test trips so Daniel can see known answers instantly.
- Deploy it to **GitHub Pages** with a GitHub Actions workflow so Daniel can open it on his phone. (The repo must be public for free GitHub Pages. This is a non-commercial prototype only; the real app moves to Cloudflare Pages in M2.)
- Reuse these screens/components in later milestones — don't build throwaway UI.

*Daniel tests (on his phone at the GitHub Pages URL):* tap "Load T1" → reveal shows $1,200 / $900 / $900 with surplus $300 each; then run a made-up trip by passing his phone around (or playing all roles) and judge whether the result and proof feel fair and clear. **This is the go/no-go point for the whole project.**

**M2 — Real backend + organizer setup (Supabase + Cloudflare, both via "Sign in with GitHub").** Supabase project linked, migrations for all tables + RLS + RPCs. Screens 1–3 working against real Supabase. Connect Cloudflare Pages to the GitHub repo and deploy; GitHub Pages can then be turned off (and the repo made private if Daniel wants).
*Daniel tests (on his phone, at the live `*.pages.dev` URL):* create a trip, add 4 spaces with photos and 4 people (one couple), see the counter turn ✓, open bidding, copy the invite link.

**M3 — Join + bid.** Screens 4–5, claim flow, `submit_bids`. Verify from the browser console that bids can't be read.
*Daniel tests:* open the invite link on his phone + 2 other browsers/devices, claim 3 different names, submit bids; confirm a claimed name is greyed out elsewhere.

**M4 — Waiting room + reveal.** Screen 6 with Realtime, `solve` Edge Function, screen 7.
*Daniel tests:* enter T1's numbers from 3 devices, watch checkmarks appear live, reveal, see $1,200 / $900 / $900 and the proof table.

**M5 — Share.** Screen 8, copy-for-group-chat text, native share sheet. Link previews in iMessage: add a Cloudflare Pages Function on `/t/:slug` that injects trip name + first photo into Open Graph tags (stays on the free plan).
*Daniel tests:* text the trip link to himself — preview shows trip name and photo; share card looks good in a screenshot.

**M6 — Polish + real trip.** Equal-split mode end to end, flag messages, empty/error states, loading states, GitHub Actions keep-alive ping for Supabase, README with setup steps.
*Daniel tests:* run a real or fake 6-person trip with friends; time from "start" to "reveal".

---

## 7. NOT in v1

- Payments, Venmo/Cash App/Splitwise integration
- User accounts, logins, trip history
- Importing Airbnb/Vrbo listings (organizer adds rooms by hand)
- Native apps, push notifications, email/SMS sending
- Partial reveals / dropping no-shows
- Budget caps inside the optimizer (v1 only reports conflicts)
- Groups of more than 2 per party, rooms holding 3+ parties
- Multiple currencies, multiple trips per organizer dashboard
- Any AI features
- The estate/heirloom draft (future product on the same engine)

---

## 8. Done means

A stranger can get a link in a group chat, pick their name, enter numbers on their phone in under 2 minutes, and see a result that the engine can prove nobody would swap — all on a $0 stack.
