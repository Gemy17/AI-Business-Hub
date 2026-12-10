# AI Business Hub

The main app for AI Business Hub: intro, sign up, onboarding, dashboard, tools, notifications and settings. AI tools plug in as modules.

- `npm install` then `npm run dev` to run locally; `npm run build` for production files in `dist/`.
- Installable app (PWA) with automatic updates: every new deploy is picked up in the background.
- Data lives on the device for now (`src/lib/store.ts`), shaped like the future shared business database.
- Add a tool: create `src/tools/<id>/index.tsx` exporting a `ToolDef` (see `src/tools/types.ts`), then list it in `src/tools/registry.ts`.
- Tools post to the dashboard with `useStore.getState().notify({ toolId, title, body, link })`.
