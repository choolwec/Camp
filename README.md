# Ambassador Camp 2026: Higher Ground

An optional phone app for Ambassador Camp 2026 (Kuzipa Campsite, 25 to 27 December 2026): party games including Truth or Dare, team points, a stamp hunt and camp rituals. It works offline and the camp never depends on it.

Build contract: `SPEC.md`. Run the checks with `npm test` (Node 22 or later, nothing to install).

Status: all milestones built (games, camp pages, team points and hunt, installable offline app, registration page, Supabase schema). See `DEPLOY.md` to publish it and for the launch checklist. Browser checks: serve the repo with `python3 -m http.server 8765`, run `node tools/build-precache.mjs`, then `node tests/browser/app.mjs` (and `play.mjs`, `pages.mjs`, `life.mjs`, `register.mjs`).
