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

- `functions/refine/index.ts`: its own edge function, at `/functions/v1/refine`. Deployed from the dashboard editor with **Verify JWT OFF**. Uses the same `ANTHROPIC_API_KEY` secret. No new tables.
- Each tool has its own manager, switched on or off in that tool's settings (stored in the Hub, `src/lib/managers.ts`).
- Support AI manager: free checks in the Hub (`src/tools/support/manager.ts`), then `support.ai` sends only the unsure Q&As to `claude-haiku-5-5` in one request (usually well under 1 cent). `support.apply` saves fixes without approving them; removed Q&As are turned off (status `rejected`), not deleted.
- Tutorial AI manager: all in the Hub (`src/tools/tutorial/manager.ts`), no AI, no backend.

## Visitor Pulse AI

- `migrations_010_pulse.sql`: its tables (`pulse_sites`, `pulse_events`). Run once in the SQL editor.
- `functions/pulse/index.ts`: its edge function, at `/functions/v1/pulse`. Deployed from the dashboard editor with **Verify JWT OFF**. Calls no AI service: choices are suggested and checked by built-in code in the Hub (`src/tools/pulse/suggest.ts`, `manager.ts`), so zero AI credits.
- The website pop-up is `widget/visitor-pulse.js` (ASCII only), served by jsDelivr from `main`. On every change bump `VERSION` there, `SCRIPT_VERSION` in the function and `?v=` in `src/tools/pulse/api.ts` together.
