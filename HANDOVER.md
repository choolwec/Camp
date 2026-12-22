# Ambassador Camp 2026: project handover

Written 20/12/2026 for Choolwe, so the work can continue from another Claude account. Camp is 25/12/2026 to 27/12/2026, so the clock matters.

## 1. Summary (read this first)

Choolwe is organising the University SDA Church Ambassadors Youth Ministry camp, "Higher Ground", at Kuzipa Campsite near the Chongwe River, about 45 km east of Lusaka. About 30 to 35 campers, all 18 or over, mostly aged 18 to 21. Five pieces of work exist:

| # | Deliverable | State | Where |
|---|---|---|---|
| 1 | Camp phone app (offline PWA) | Built and live. Needs real-phone testing and content from Choolwe | https://choolwec.github.io/Camp/ , repo github.com/choolwec/Camp (main) |
| 2 | Kuzipa campsite map | Done, feeds the app's home screen | /mnt/project-files/kuzipa-d/index.html (final), older versions in sibling folders |
| 3 | Camp brochure | Updated to Camp 3, schedule further tweaked | /mnt/project-files/2026 Ambassador Camp 3.pdf |
| 4 | Dinner look book (Old Caribbean) | Built, PDF exists, photo set may still change | /mnt/project-files/camp-lookbook/Dinner-Look-Book.pdf |
| 5 | Registration page and Supabase | Page and schema written, Supabase NOT created yet | repo: register.html, supabase/schema.sql |

Most urgent open items (details in section 8): get the leaders' phone numbers and menus into the app, hunt codewords, Choolwe's dares file, test offline scanning on two real phones, decide on Vercel (probably unnecessary now) and Supabase/registration.

## 2. Working style and standing decisions

- Choolwe works in an AB Bank Zambia workspace. Org rules apply: British English, no emojis, dates DD/MM/YYYY, treat outputs as drafts, never invent figures or legal citations (confirm laws against official sources), no personal data pasted into Claude (NRC numbers and similar).
- Replies should lead with the result, be short, and name what they need from Choolwe. They check on their phone and skim.
- Choolwe gives voice-style, iterative feedback. Expect "too basic, make it better" loops. They reject generic or cartoon looks and want something memorable.
- Camp has zero mobile network (confirmed 19/12). Everything used at camp must work offline. Registration is online and happens before camp.
- App is optional fun, never a dependency. Paper programme must exist as backup.
- Campers only (not parents), English only, all 18+. No campers under 18.
- Group is a church youth group: no Sabbath lock on games (gentle note only). Sabbath times are approximate.
- Meeting point: University SDA Church Lusaka. Departure Friday 25/12/2026 at 05:00, arrive about 08:00 and start activities.
- Dinner is Saturday 26/12/2026, with one dress theme "Old Caribbean" (vintage 1950s to 1970s island style).

## 3. Camp phone app (repo choolwec/Camp)

**Live:** https://choolwec.github.io/Camp/ (GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to main; the workflow runs `npm test`, builds `precache.json`, and publishes `index.html register.html sw.js precache.json manifest.webmanifest icons src`).

**Stack:** plain ES modules, plain CSS, JSON content, no framework, no bundler, no npm runtime dependencies. Vendored: `src/vendor/qrcode.mjs` (MIT) and `jsQR.js` (Apache-2.0). Node 22 or later for tests. Service worker `sw.js` for offline. Contract file `SPEC.md` (read it before changing anything; dependency direction is vendor < lib < ui < content < games and features < shell; no top-level side effects in modules).

**Layout:**
- `src/lib` ids, rng, time, storage, eventlog, outbox, qrcodec, sync, teamcode, registration, supabase-transport
- `src/ui` design tokens, components, theme, icons
- `src/content/*.json` all text content: camp, schedule, places, info (meals, packing, travel, emergency), rules, announcements, truth-or-dare, party, words, quiz, hunt, missions, awards, prompts
- `src/games` about 20 games: truth-or-dare, would-you-rather, never-have-i-ever, most-likely-to, two-truths-and-a-lie, hot-seat, finish-the-sentence, charades, who-am-i, categories, odd-one-out, pass-the-bomb, draw-and-pass, hum-the-tune, story-chain, wolves, quiz, spin-the-wheel, team-challenge, quick-tools
- `src/features` camp pages, camp life (team join, points, stamp hunt, people met, awards, Fire Words, Letter to 2030 me, Wrapped), scanner, offline share, map world
- `src/shell/app.js` router and shell
- `tools/` `build-precache.mjs`, `validate-content.mjs`, `team-cards.mjs` (printable team code cards, 45 cards, 9 per team), `leader-pin.mjs`
- `supabase/schema.sql`, `register.html`, `vercel.json`, `DEPLOY.md`

**Design (latest round, 19/12):** the illustrated map of Kuzipa is the home screen: full-screen, pannable, day and night (night automatic from 18:00 camp time), tappable pins that open place cards, ambient campers, fire, bunting, animals, balloon, bats. Pages use a scenic banner coloured by place. Schedule is a timeline, points is a race track, hunt is a stamp book, People Met is a pass with QR, News is a notice board, Emergency has big call buttons.

**How offline works with no network:**
- Campers open the live address once on signal, add to Home Screen, open it once. More, then Offline check, must say "Ready for camp".
- Points are per phone. Campers open Team points, then Send my scores, which shows QR codes, and a leader scans them (Scan a code).
- Leader tools (More menu): bonus points, a leaderboard code everyone can scan, news codes. Locked until a leader PIN is set: run `node tools/leader-pin.mjs <PIN>`, paste the printed hash into `src/content/camp.json` as `"leaderPinHash"`, commit and push. `leaderPinHash` is currently NOT set, so Leader tools are locked. Only a hash is stored; it is a convenience lock, not security.
- Personal data (name, age, guardian details) exists only in the online registration table, never in the event log, outbox or QR packets (SPEC rule 7).

**Checks:**
- `npm test` runs `node --test tests/*.test.mjs` (core, content, games logic, log/sync, QR, camp life).
- Browser checks in `tests/browser`: serve the repo with `python3 -m http.server 8765`, run `node tools/build-precache.mjs` first, then `node tests/browser/app.mjs` (also `play.mjs`, `pages.mjs`, `life.mjs`, `register.mjs`). Playwright/Chromium needed.
- Known gaps: not tested on real phones; live camera scanning never tested; 13 of the newer games only smoke-tested.

**Decisions made:** Truth or Dare has NO passes or swaps, four intensity levels Chill, Spicy, Bold, Wild with higher intensity (a "skip button" question was left open). Starter set of 20 cards per level exists (97 ids in the file in total) and a leader must read every card before camp. No Sabbath lock. Meeting point University SDA Church Lusaka. Teams are created by the app. App name "Ambassador Camp 2026: Higher Ground".

**Hosting position:** the app is already live on GitHub Pages, which is free and needs no signup beyond GitHub. Vercel was attempted (see section 9) but is not needed. `vercel.json` and DEPLOY.md still describe Vercel; GitHub Pages is the working route.

## 4. Kuzipa campsite map

Confirmed location (Choolwe's own coordinates): -15.343172, 28.7286865, on the Chongwe River gorge. An earlier pin at -15.3746, 28.3664 was wrong. Confirmed by Choolwe's annotated satellite image (positions are metres east and north of the pin, approximate):

1. Tents, about 7 dark walled concrete slabs, around (-13, 59)
2. Play Area: giant chess and red/green courts, (-27, 136)
3. Car Park: large bare area, (70, 7)
4. Main Shelter: long roofed building, (14, 41)
5. Kitchen: the only blue-roof building inside the camp, (-67, 21)
6. Secondary Shelter, (-114, -10)
7. Riverside, (-168, -5)
- Toilets and showers: cluster of small walled squares south-west of the tents (-49, 71) plus the striped block at (-67.5, 110.7)
- The three other blue-roof buildings north-east of the pin are outside the camp (Choolwe). An obstacle course around the site exists but its route is hidden by trees, so it is not on the map. Fire pit placed by choice next to the play area.

Imagery: free Esri World Imagery, maximum native zoom 17 here. No Google or Bing imagery (terms of service), no external fonts. Chosen art direction: concept D, night campfire, with a separate day look. Final standalone version `/mnt/project-files/kuzipa-d/index.html`; earlier ones `kuzipa-map`, `kuzipa-illustrated`, `kuzipa-real`, `kuzipa-five`, offline zip `kuzipa-map-offline.zip`. Camp staff should check labels before anyone relies on them for safety.

## 5. Brochure

Original `2026 Ambassador Camp.pdf`, then `... 2.pdf`, then `... 3.pdf` (current, 19/12). Camp 3 changes: dates 25 to 27 Dec, two nights, "three days", calendar page rebuilt (Friday depart 05:00, arrive about 08:00, Thursday removed), title "The Climb", Friday evening supper plus movie night, bonfire and talent showcase moved to Saturday evening, dress code Old School & Caribbean Wear. Method was overlay patches in Chrome SVG and pymupdf, scripts lost with the container. Known stale: page 10 photo still shows suits; dress code on brochure says Old School and Caribbean, while the look book narrowed it to one theme, "Old Caribbean" (decide whether to update the brochure again); fee K1,500 unchanged. Each PDF is about 39 MB.

## 6. Dinner look book

Ask: PDF look book for the Ambassador Dinner on Saturday 26/12/2026. One theme "Old Caribbean". Editorial layout (not brochure style): 8 pages max, photo cover with bonfire string-lights vibe, pages 2 to 6 looks with explainers and captions naming pieces and colours, pages 7 and 8 mood board, men and women. Output `/mnt/project-files/camp-lookbook/Dinner-Look-Book.pdf` (10 MB). Source `camp-lookbook/pdf-src/lookbook6.html` (later iterations up to `lookbook10.html` exist; check which one produced the current PDF) with crops in `c/`, `c2/`, `c3/`, fonts in `fonts/`. Rendered with `google-chrome --headless --print-to-pdf`, A4, Instrument Sans.

Photos: collected by a thread driving Claude in Chrome on Choolwe's PC from Pinterest, saved flat in `/mnt/project-files/` (`carib2-*`, `couple-*`, `guys-*`, `ladies-*`, `mens-*`, `cover-option-*`) with credits in `sources*.txt` and `carib2-sources.txt`. Some may be AI-generated (80s MTV man, 70s flares, 50s polka dot dress). Credits line on the last page. Rejected earlier: interactive illustrated page, brochure-style layout, full-page-only layouts. The Pinterest collection thread is "review_ready".

## 7. Registration and Supabase

`register.html` plus `src/lib/registration.js` collect camper name, age, parent or guardian details and consent. Without Supabase it shows "Registration is not open yet". Not set up: `src/config.js` has empty `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Steps are in `DEPLOY.md` section 2: create a free Supabase project, run `supabase/schema.sql`, put the Project URL and anon public key (never the service_role key) in `src/config.js`, add leaders under Authentication and in the `leaders` table (only they can read `campers`), push. Free projects pause after about a week of inactivity, so open the dashboard before camp. Choolwe must decide how long registration data is kept and delete it after; check Data Protection Act 2021 against the official text before collecting parents' details (I did not verify it).

## 8. Open items (priority order)

1. **Phone numbers** for the camp leader, first aider and ambulance, and meeting point details: `src/content/info.json` (emergency and travel). A qualified leader must check the emergency card and rules.
2. **Test on two real phones in airplane mode**: install, Offline check, send scores by QR, scan, leaderboard code. Never tested with a real camera.
3. **Leader PIN**: generate and add `leaderPinHash` to `camp.json`.
4. **Truth or Dare**: Choolwe's dares file to merge into `src/content/truth-or-dare.json` (one per line, truth or dare, level). A leader must read all cards. Decide on a skip button.
5. **Menus**: all six meals say "To be confirmed with the Kuzipa kitchen" in `info.json`.
6. **Hunt codewords**: placeholders in `src/content/hunt.json`; hide real codewords at the stations. Team code cards: `node tools/team-cards.mjs` (copy at `/mnt/project-files/camp-team-cards.html`); keep private until camp.
7. **Registration**: create Supabase, or drop registration and collect details another way.
8. Rewrite DEPLOY.md and README.md to say GitHub Pages is the live host.
9. Update brochure for the single "Old Caribbean" dress theme if wanted, and reconcile with the look book.
10. Print a paper programme as backup.
11. Get camp staff to check the map labels.

## 9. Gotchas and history

- **Vercel**: Vercel was signed in as GitHub account CCheelo, but the repo belongs to choolwec, so import offered only a private copy (rejected). Choolwe then switched to authorising choolwec; the deploy stopped on Vercel's "verify your identity" email code, which only Choolwe can enter. The Chrome session on desktop DESKTOP-URJAE1B was paused. GitHub Pages was then used instead and is live. Do not enter 2FA or verification codes on Choolwe's behalf. UPDATE 20/12/2026 10:17 UTC: the Vercel project "camp" (team choolwecs-projects) is now connected to choolwec/Camp and builds previews of every branch and PR; the PR 1 preview deployed as Ready. Confirm the production URL in the Vercel dashboard.
- Claude-in-Chrome and Remote Control sessions ran on Choolwe's PC (folders C:\Users\hp\Downloads and C:\Users\hp\Downloads\Camp). The cloud container has no browser access to Pinterest or Google Maps.
- `pin.it` links can be fetched (page, then `i.pinimg.com/originals`).
- An artifact once failed to open for Choolwe: avoid external fonts and heavy dependencies; test with offline files.
- Screenshots from Choolwe's phone were rotated about 142 degrees, so the river looked east; on a north-up map it is about 250 m west of the camp.
- Files on a container's own disk are lost; everything durable is in the GitHub repo or `/mnt/project-files/`. Scripts used to patch the brochure were in `/tmp` and are gone.
- Earlier app idea lists: `/mnt/project-files/camp-app/ideas.md` (70 ideas) and `shortlist.md`. Choolwe's yes/no picks are below.

**Choolwe's app picks (18/12):** YES: offline pack, install, QR share, leader update code and admin page, printable pack, dark mode, What's Next, schedule, meal plan, packing list, getting there, rules, announcements, lost and found, tap-a-place cards, emergency button, first aid and assembly pins, hydration reminders, team points (app makes the teams). NO: backup, big text, languages, duty rosters, tent lookup, lift share, weather, kitty, tuck shop, river zones, GPS dot and alerts, roll call, buddy cards, check-out, open/closed banners, night walk, snake card, malaria, lost card, incident log, field guide, night sky.

## 10. How to resume on another account

1. Give the new session access to repo `choolwec/Camp` (GitHub login choolwec) and, if it runs in the same project, the shared folder `/mnt/project-files/`. If it is a fresh project, upload this file plus the PDFs, `camp-lookbook`, `kuzipa-d` and `camp-team-cards.html` from the Library, because a new account will not see the old files.
2. Tell it: "Read HANDOVER.md, SPEC.md and DEPLOY.md in the Camp repo, then start at open item 1 in section 8."
3. Project memory notes from this project (schedule change, lookbook brief, site build state) are summarised above; the new account will not have them.
4. Clone: `git clone https://github.com/choolwec/Camp`, run `npm test` (needs Node 22 or later), edit JSON content in `src/content`, push to main to redeploy.
5. Do not paste NRC numbers, passport numbers or personal addresses into Claude. The camper registration data is parents' and campers' personal data; keep it in Supabase and out of chat.
