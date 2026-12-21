# Ambassador Camp 2026 app: build contract (M0)

Every later milestone is written from this file alone. If a rule is missing, add it here first, then build.

## 1. What this is
An optional phone app for Ambassador Camp 2026, "Higher Ground", University SDA Church Ambassadors Youth Ministry, Kuzipa Campsite, 25 to 27 December 2026 (2 nights, ages 16 to 21 on the brochure, all campers are 18 or over, about 35 people). It adds games, team points and rituals. The camp never depends on it. All times are Africa/Lusaka (UTC+2, no daylight saving).

## 2. Hard rules
1. Plain ES modules, plain CSS, JSON content. No framework, no bundler, no npm runtime dependencies. Vendored libraries only: `src/vendor/qrcode.mjs` (MIT) and `src/vendor/jsQR.js` (Apache-2.0).
2. Offline first. Everything works with no network after one load. Network features (registration, sync) never block anything.
3. Each file is written once from this spec. A file is reopened only when its own check fails.
4. Dependencies run one way: vendor < lib < ui < content < games and features < shell. Nothing imports anything later in this order. Games and features never import each other.
5. No top-level side effects in modules (no DOM or storage access at import time). Everything is a function or a factory.
6. All user-facing text is British English. Dates DD/MM/YYYY in text, ISO in data.
7. Personal data (name, age, parent or guardian details, consent) exists only in the online registration table (M8). It never enters the event log, the outbox, QR packets or the offline cache of other campers' phones. Event records reference a camper by `cid` (camper id) and a display name only.
8. The app must not be needed to run camp. Safety information also exists on paper (M10).

## 3. File tree (milestone that writes each)
```
src/vendor/        qrcode.mjs, jsQR.js                      (M1)
src/lib/           ids rng time storage eventlog outbox qrcodec sync teamcode   (M1)
src/ui/            tokens.css components.css components.js  (M2)
src/content/       *.json                                   (M3)
src/games/         _engine.js, one file per game            (M4, M5)
src/features/      one file per feature                     (M6, M7)
src/shell/         app.js router.js home.js                 (M9)
tests/             one *.test.mjs per module                (with its milestone)
tools/             validate-content.mjs, build-precache.mjs (M3, M8)
index.html, manifest.webmanifest, sw.js                     (M8, M9)
```

## 4. Data contracts

### 4.1 Camp config: `src/content/camp.json`
```
{ "name": "Ambassador Camp 2026", "theme": "Higher Ground", "church": "University SDA Church",
  "ministry": "Ambassadors Youth Ministry", "tagline": "Faith, Leadership, Service",
  "tzOffsetMin": 120, "start": "2026-12-25", "end": "2026-12-27",
  "location": {"name": "Kuzipa Campsite", "lat": -15.343172, "lng": 28.7286865},
  "teams": [{"id": "t1", "name": "...", "colour": "#hex", "motto": "..."}],
  "teamCodeSeed": "string", "codesPerTeam": 8,
  "sabbath": {"start": "2026-12-25T18:00", "end": "2026-12-26T18:30", "mode": "gentle"},
  "verses": [{"ref": "Psalm 61:2", "text": "..."}] }
```
`sabbath.mode` is `off`, `gentle` (games show a quiet note and ask to confirm) or `locked` (games hidden). Times are approximate and set by leaders. Dates are `YYYY-MM-DD`, local datetimes `YYYY-MM-DDTHH:MM` in camp time.

### 4.2 Schedule: `schedule.json`
```
{ "version": 1, "updated": "2026-12-19",
  "items": [{"id": "s01", "day": "2026-12-25", "start": "08:00", "end": "09:00",
             "title": "...", "place": "placeId|null", "kind": "worship|meal|activity|travel|free|night",
             "note": "optional" }] }
```
`end` optional. Items sorted by day then start. A moved item keeps its id and gets `"changed": "Moved to 15:30"`.

### 4.3 Places: `places.json`
```
{ "places": [{"id": "main-shelter", "name": "...", "blurb": "...", "tags": ["worship","toilets","water","firstaid","food","play"],
              "x": 0.0-1.0, "y": 0.0-1.0, "next": true }] }
```
`x`,`y` are fractions of the map image. `next: true` means the card shows the next scheduled event at this place.

### 4.4 Other content files
| File | Shape |
| --- | --- |
| `info.json` | `{"meals":[{"day","start","title","menu"}], "packing":[{"group","items":[{"id","text","must":bool,"note"}]}], "rules":["sentence"], "travel":{"steps":[...],"contacts":[{"label","phone"}]}, "emergency":{"numbers":[{"label","phone"}],"say":["line"],"location":"text"}}` |
| `dinner.json` | `{"title","line","day","start","wear","mood","table","flow":[{"id","title","text"}],"palette":["#hex"]}` |
| `announcements.json` | `{"items":[{"id","t":"ISO","level":"urgent|info|fun","title","body","team":null}]}` |
| `truth-or-dare.json` | `{"levels":[{"id":"chill|spicy|bold|wild","name","blurb"}],"cards":[{"id","level","type":"truth|dare","text","group":bool}]}` |
| `party.json` | `{"wyr":[{"id","a","b"}],"mostLikely":[{"id","text"}],"never":[{"id","theme","text"}],"twoTruths":[{"id","scaffold"}],"hotSeat":[{"id","text"}],"finish":[{"id","text"}]}` |
| `words.json` | decks for guessing games: `{"decks":[{"id","name","words":["..."]}]}` |
| `quiz.json` | `{"questions":[{"id","deck":"bible|zambia","tier":1|2|3,"q","options":["..."],"answer":0,"ref":"optional"}]}` |
| `hunt.json` | `{"stations":[{"id","placeId","clue","codeword","tier":"easy|medium|hard","points":n}]}` |
| `missions.json`, `awards.json`, `prompts.json` | `{"items":[{"id","text"}]}` (awards also have `"category"`) |

Every item has a stable string `id`. Ids never change once published, because the seen-list and the event log refer to them.

### 4.5 Event log record (the single source of truth for points, stamps and badges)
```
{ "id": "id", "t": epochMs, "dev": "deviceId", "type": "points|stamp|badge|met|vote|nomination|letter|void",
  "team": "t1|null", "cid": "camper id|null", "who": "display name|null",
  "pts": integer|null, "reason": "text", "ref": "id of item, station, game|null", "meta": {} }
```
Rules: append-only; `void` records carry `ref` = id of the record they cancel; the log is merged by `id` (idempotent); totals are always computed from the log, never stored.

### 4.6 Scoring rules: `rules.json`
`{"caps":{"perReasonPerTeam":{"game":60,"kindness":40},"perGame":30},"tiebreak":"most distinct reasons"}`. `eventlog.teamTotals(events, rules)` applies caps by `meta.cat`.

### 4.7 Team codes
6 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0, O, 1, I, L). Derived deterministically from `teamCodeSeed`, team id and index, so any phone can validate offline. Codes are printed on cards dealt at arrival.

### 4.8 QR packets
Text form: `K1.<kind>.<mid>.<n>/<total>.<chunk>.<crc>` where `mid` is 6 hex characters identifying the whole message, `chunk` is a slice of the base64url payload and `crc` is the CRC-32 (8 hex) of the chunk. `kind` is one of `lb` (leaderboard snapshot), `an` (announcement), `ev` (event records), `card` (a camper card). Chunks default to 450 characters (at most 900) so codes stay easy to scan. Receivers reassemble in any order and drop duplicates.

### 4.9 Registration (online only, built in M8)
Table `campers`: `cid`, `name`, `age`, `parent_name`, `parent_phone` (parent or next of kin; all campers are adults, so no guardian consent is needed), `consent_participation`, `consent_photos`, `consent_extras`, `notes` (optional), `team`, `created_at`. Readable only by named leaders through row-level security. A separate public view exposes `cid`, `display_name`, `team` to the app. Retention date decided with the church.

## 5. Game interface (`src/games/*.js`)
```
export default {
  id: "truth-or-dare", title: "Truth or Dare", blurb: "one line", group: "cards|guess|deduction|fast|brain|team",
  minPlayers: 2, maxPlayers: 40, pass: true,      // true if one phone is passed around
  content: ["truth-or-dare"],                      // content files it needs
  mount(root, ctx) { /* render into root */ return { destroy() {} }; }
}
```
`ctx = { players: [{id, name, teamId, teamName, teamSymbol}], teams: [{id, name, colour, symbol}], rng, content(name), store, award({team, who, pts, reason, ref, cat}), ui, back(), now(), settings }`. A game only talks to `ctx`. It awards points by calling `ctx.award`, never by writing the log. Games must: allow skipping any prompt, support a pause, keep secrets behind hold-to-reveal with a 3-second auto-hide, never repeat a card (use `ctx.rng.deck`), and work offline.

## 6. Feature interface (`src/features/*.js`)
`export default { id, title, icon, nav: "home|more", mount(root, ctx), badge?(ctx) }` with the same `ctx` plus `ctx.log` (read-only event view) and `ctx.sync`.

## 7. Design: "Night at Kuzipa"
- Tokens are in `src/ui/tokens.css`. Dark, warm and quiet: one accent (ember gold), glass surfaces, no hard outlines. Fonts are Fraunces (headings) and Instrument Sans (text), both SIL OFL, bundled in `src/ui/fonts/` so nothing loads from outside.
- `src/ui/scene.js` draws the sky and landscape behind every screen. It follows the camp clock; on Today the day can be dragged through.
- `src/ui/art.js` draws the game posters and team crests. `src/ui/motion.js` holds transitions, haptics, sounds and swipes.
- Themes: follow the sky (default), always night (`dark`), bright sun (`sun`, paper and ink for reading outdoors).
- Five tabs: Today, Games, Map, Team, Camp. The tab bar is hidden inside a game and in the camp passport.
- Team colours never carry meaning alone; always add a shape or label. Motion stops when the phone asks for reduced motion.
- Check new screens at 320x568, 360x640, 390x844, 430x932 and a tablet width.

## 8. Content style guide
British English, short sentences, warm and plain. Clean and kind: no alcohol, nudity, romance or pressure; nothing near the river, heights, fire, roads or food waste; no singling people out. Everything skippable. Zambian references welcome. Scripture is quoted from the brochure; other verses need a leader's check and a stated translation. Safety, medical and contact content is placeholder until a leader supplies it, and is marked `"todo": true`.

## 9. Tests
`node --test tests/`. Every lib module has a test file. Content is checked by `tools/validate-content.mjs` against section 4. Games are checked in M4 with a scripted harness. A milestone is done only when its checks pass.

## 10. Milestones and outputs
M0 this file. M1 libs and tests. M2 design system. M3 content and validator. M4 engine and card games. M5 other games. M6 camp pages. M7 camp life features. M8 packaging, registration, sync. M9 shell and integration. M10 rehearsal and launch.

## 11. Notes added during M3
- `places.json` `x` and `y` are `null` until the map thread supplies the real positions. The map page (M6) must cope with null and fall back to a list.
- Schedule, rules, meals, hunt codewords and emergency items marked `"todo": true` are placeholders or approximate times. Leaders confirm them before camp. The app shows a small "to be confirmed" mark on them.
- `prompts.json` items have a `kind`: `fire`, `letter`, `meal`, `spark` or `team`.
- All campers are 18 or over. Registration keeps parent or next-of-kin details for emergencies only.
- Truth or Dare cards marked `"seed": true` are placeholders until Choolwe's dares file arrives.
