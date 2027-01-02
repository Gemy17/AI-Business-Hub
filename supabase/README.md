# Support AI backend

Live at `https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/support` (Supabase project "support-ai", org "AI Business Hub", free plan).

- `schema.sql`: tables (run once in the SQL editor). RLS is on with no policies: only the edge function (service role) reads or writes.
- `seed.sql`: knowledge templates (Junior Jobs). Re-run after editing `seed/junior-jobs-knowledge.md` (regenerate seed.sql from it).
- `functions/support/index.ts`: the one edge function. Deployed from the dashboard editor with **Verify JWT OFF**.
- AI key: pasted by the owner in the hub (Support AI, Install & settings, AI brain), or set an `ANTHROPIC_API_KEY` secret for all bots.

The chat bubble script is `widget/support-ai.js`, served by jsDelivr from the `main` branch.

## Tutorial AI

- `migrations_007_tutorial.sql`: its tables (`tutorial_sites`, `tutorials`, `tutorial_progress`). Run once in the SQL editor.
- `functions/tutorial/index.ts`: its edge function, at `/functions/v1/tutorial`. Deployed from the dashboard editor with **Verify JWT OFF**. Calls no AI service: tutorials are written by the built-in writer in the Hub (src/tools/tutorial/autowrite.ts), so zero AI credits.
- The website script is `widget/tutorial-ai.js` (ASCII only), served by jsDelivr from `main`. On every change bump `VERSION` there, `SCRIPT_VERSION` in the function and `?v=` in `src/tools/tutorial/api.ts` together.

## Refining AI (the managers)

- `functions/refine/index.ts`: its own edge function, at `/functions/v1/refine`. Deployed from the dashboard editor with **Verify JWT OFF**. Calls no AI (the managers are free). No new tables.
- Each tool has its own manager, switched on or off in that tool's settings (stored in the Hub, `src/lib/managers.ts`).
- Support AI manager: free checks in the Hub (`src/tools/support/manager.ts`), no AI. `support.apply` saves fixes without approving them; removed Q&As are turned off (status `rejected`), not deleted. Insights groups are made by `groupByTopic()` in the same file, also free.
- Tutorial AI manager: all in the Hub (`src/tools/tutorial/manager.ts`), no AI, no backend.

## Visitor Pulse AI

- `migrations_010_pulse.sql`: its tables (`pulse_sites`, `pulse_events`). Run once in the SQL editor.
- `functions/pulse/index.ts`: its edge function, at `/functions/v1/pulse`. Deployed from the dashboard editor with **Verify JWT OFF**. Calls no AI service: choices are suggested and checked by built-in code in the Hub (`src/tools/pulse/suggest.ts`, `manager.ts`), so zero AI credits.
- The website pop-up is `widget/visitor-pulse.js` (ASCII only), served by jsDelivr from `main`. On every change bump `VERSION` there, `SCRIPT_VERSION` in the function and `?v=` in `src/tools/pulse/api.ts` together.

## Marketing AI

Step-by-step platform setup, quickest first: see `docs/linking-setup.md`.

- `functions/social/index.ts`: its edge function, at `/functions/v1/social`. Deployed from the dashboard editor with **Verify JWT OFF**. Calls no AI. It only swaps sign-in codes for tokens (the app secrets stay here, never in the app), refreshes tokens, and stores post pictures for Instagram and Google in a public bucket `marketing-media` (made by itself on first use, and only for callers with a real linked Instagram or Google account).
- Tokens are kept on the owner's computer, locked with Windows' safeStorage, one file per business (`electron/social.cjs`). Nothing about one business is shared with another.
- Secrets (set only the ones for the platforms that are approved; the rest show "Post it yourself"):
  - Facebook + Instagram: `META_APP_ID`, `META_APP_SECRET` (redirect `https://www.facebook.com/connect/login_success.html`)
  - Google Business + YouTube: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (desktop OAuth client; redirect `http://127.0.0.1:53682/callback`)
  - X: `X_CLIENT_ID`, `X_CLIENT_SECRET`
  - Reddit: `REDDIT_CLIENT_ID` (an "installed app")
  - TikTok: `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`
  - Optional `SOCIAL_REDIRECT` to change the local redirect address.
- No tables. Everything else in Marketing AI (business types, plans, posts, designs, flyers, managers) runs in the Hub with no backend.

## Canva (v0.9.56, whole Hub)

- Each business links its OWN Canva account (free is fine) in onboarding or Settings → Linked accounts. Tools use it with plain code (no AI): Marketing AI sends pictures and flyers to Canva to edit, brings them back, and uses Canva designs in posts; Visitor Pulse can use a Canva design as the pop-up logo.
- Uses the same `social` function: set `CANVA_CLIENT_ID` and `CANVA_CLIENT_SECRET` and redeploy it (Verify JWT OFF). Until they're set, the Link Canva button says linking isn't switched on yet.
- Canva Developer Portal (canva.dev → Your integrations): make a **public** integration; scopes `profile:read`, `design:meta:read`, `design:content:read` + `write`, `asset:read` + `write`; redirect URL `https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/social/callback` (or set `CANVA_REDIRECT`). Canva needs multi-factor sign-in on the developer account. Until Canva reviews and approves the integration, only the developer's own Canva account can link.
- Tokens stay on the owner's computer in `canva-accounts.json`, locked with safeStorage, per business (`electron/canva.cjs`). Canva refresh tokens work once, so only one refresh runs at a time. "Delete everything" and a new account remove every Canva link on that computer.

## Reset tool (v0.9.55)
- Each tool's settings has a "Reset tool" button. Support AI, Tutorial AI and Visitor Pulse call a new `owner.delete` action, which deletes only the bot or site that owns the caller's secret (its knowledge, chats, Q&A, tutorials, progress, answers and leads go with it through `on delete cascade`). No new tables.
- Redeploy `support`, `tutorial` and `pulse` (Verify JWT OFF) for it to remove the online copy. Until then the Hub offers "Reset this computer only".

## Accounts and teams (v0.9.60)
- `migrations_012_team.sql`: accounts, sessions, businesses, members, invite codes, shared Hub data. Run once in the SQL editor.
- `functions/team/index.ts`: its edge function, at `/functions/v1/team`. Deployed from the dashboard editor with **Verify JWT OFF**. Calls no AI.
- `src/lib/sync.ts` keeps every computer in a team in step (one row per part of the Hub, `src/lib/merge.ts` combines two people's edits). Every call is limited to the caller's own business.
- Not shared: website sign-ins, linked Canva and social accounts, light or dark mode. Each computer has its own.
- Removing someone changes the tools' private keys, so the old ones on their computer stop working.
