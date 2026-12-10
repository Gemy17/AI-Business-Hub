# Support AI backend

Live at `https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/support` (Supabase project "support-ai", org "AI Business Hub", free plan).

- `schema.sql`: tables (run once in the SQL editor). RLS is on with no policies: only the edge function (service role) reads or writes.
- `seed.sql`: knowledge templates (Junior Jobs). Re-run after editing `seed/junior-jobs-knowledge.md` (regenerate seed.sql from it).
- `functions/support/index.ts`: the one edge function. Deployed from the dashboard editor with **Verify JWT OFF**.
- AI key: pasted by the owner in the hub (Support AI, Install & settings, AI brain), or set an `ANTHROPIC_API_KEY` secret for all bots.

The chat bubble script is `widget/support-ai.js`, served by jsDelivr from the `main` branch.
