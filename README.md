# AI Business Hub

Desktop app for building companies: intro, sign up, onboarding, dashboard, tools, notifications and settings. AI tools plug in as modules later.

**Download (Windows):** https://github.com/Gemy17/AI-Business-Hub/releases/latest/download/AI-Business-Hub-Setup.exe

## How it's put together
- React + TypeScript + Tailwind UI (`src/`), wrapped as a desktop app with Electron (`electron/`).
- Auto-updates with electron-updater from this repo's GitHub releases. The app checks on start and hourly, downloads quietly, and installs on next launch (or "Restart to update").
- Data is saved on the computer (`src/lib/store.ts`) and shared online with the business's team (`src/lib/sync.ts`, `supabase/functions/team`). No sample data.
- Add a tool: create `src/tools/<id>/` with its pages, fill in `pages` and set `status: 'available'` in `src/tools/registry.ts`.

## Releasing an update
1. Bump `version` in `package.json`.
2. Commit, then tag and push: `git tag v0.2.1 && git push origin main v0.2.1`.
3. GitHub Actions builds the installer and publishes the release. Installed apps update themselves.

## Local
- `npm install`, then `npm run dev` (browser) or `npm run app` (desktop window).
