# Deploying the camp app

The app is a static site. Nothing runs on a server except the optional Supabase database for registration and online sync.

## 1. Put the site on Vercel (free Hobby plan)
1. Sign in at vercel.com with GitHub and choose **Add New, Project**. Import the `Camp` repository.
2. Leave the framework as **Other**. `vercel.json` already sets the build command (`node tools/build-precache.mjs`) and the output folder. Press **Deploy**.
3. Open the address Vercel gives you (for example `camp-xyz.vercel.app`) on a phone. Each push to `main` redeploys.
4. The Hobby plan is for non-commercial use and has usage limits. Check the current limits at https://vercel.com/docs/limits before camp. This is a small church camp app, so it should be well inside them, but confirm.

## 2. Turn on registration and online sync (Supabase free plan)
Skip this and the app still works fully offline. Without it, `register.html` shows "Registration is not open yet".
1. Create a project at supabase.com. Note a strong database password somewhere safe. Do not share it.
2. Open **SQL Editor**, paste all of `supabase/schema.sql` and run it.
3. Open **Project Settings, API**. Copy the **Project URL** and the **anon public** key into `src/config.js`. Never use the `service_role` key anywhere in this repo.
4. Open **Authentication, Users** and add each leader who should see registrations. Then in **Table Editor, leaders** add their email addresses. Only those people can read the `campers` table.
5. Commit the change to `src/config.js`. Vercel redeploys.
6. Share `https://<your-address>/register.html` with campers about a week before camp.
7. Supabase free projects pause after about a week with no activity (https://supabase.com/kb/faqs/platform/free-project-pausing). Open the dashboard before camp to make sure it is awake.

What the public key can do: add a registration, and add or read points events (first names and team ids only). It cannot read registrations. Because anyone with the app address could add fake points, treat the online scoreboard as friendly, not tamper-proof. Leaders can delete a bad row in the dashboard.

## 3. Before camp checklist
- Leaders fill in everything marked "To be confirmed": phone numbers (`info.json` emergency and travel), menus, rules, times. A qualified leader or the first aider must check the emergency card and the rules.
- Replace the placeholder codewords in `src/content/hunt.json` with real ones and hide them at each station. Print the team code cards with `node tools/team-cards.mjs` (opens `team-cards.html`, 45 cards, 9 per team) and hand them out. Keep the printed set private until camp.
- Add Choolwe's Truth or Dare file to `src/content/truth-or-dare.json`. A leader should read every card.
- Run `npm test` and the checks in `tests/browser`. Then open the live address on about 10 real phones, install it, switch to airplane mode and confirm it still opens and a game works.
- Decide how long registration details are kept and delete them from the dashboard after that date. Check the Data Protection Act 2021 requirements against the official text before collecting parents' details.
- Print the paper programme as a backup. The camp must not depend on the app.

## Working with no signal at camp (confirmed: there is none)
Everything campers use works offline once the app is installed. Do these while still on signal:
1. Every camper opens the live address, adds it to the Home Screen, and opens it once. More, then Offline check, must say **Ready for camp**.
2. Registration needs signal, so it happens before camp. Nothing at camp talks to Supabase.
3. Points on one phone stay on that phone until shared. Campers open **Team points, Send my scores** and a leader scans the codes with **Scan a code**. Leaders open **More, Leader tools** to add bonus points, show a **leaderboard code** that campers scan, and post **news codes**.
4. **Leader PIN:** pick a PIN of 4 or more digits and run `node tools/leader-pin.mjs <PIN>`. Paste the printed value into `src/content/camp.json` as `"leaderPinHash"`, commit and push. Only the hash is stored. This is a convenience lock for a friendly game, not strong security, so do not reuse a PIN you use anywhere else. Until it is set, Leader tools stay locked.
5. Do a trial at the church: two phones in airplane mode, send scores, scan, check the leaderboard code.
