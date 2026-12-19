# Architectural & Implementation Decisions

This log records technical choices made whenever `project.md` leaves implementation details open.

## Phase 0 — Scaffolding and Asset Manifest

1. **Runtime & Workspace Tooling**
   - Standardized on Node.js 22 LTS (`>=20.9.0`) and `pnpm` workspaces (`apps/*`, `packages/*`) so Next.js 15+ App Router, Tailwind CSS v4, and Fastify v5 run cleanly.
   - Root `pnpm dev` uses `concurrently` to boot `@quizblast/web` (`http://localhost:3000`) and `@quizblast/server` (`http://localhost:4000`) side-by-side.

2. **Shared Package Consumption (`@quizblast/shared`)**
   - `packages/shared` exports TypeScript source directly via `"exports": { ".": "./src/index.ts" }` during development (`tsx` on server, `transpilePackages: ["@quizblast/shared"]` in Next.js) and builds to `dist/` for production verification.

3. **ESLint & Formatting**
   - Configured ESLint v9 flat config (`eslint.config.mjs`) with `typescript-eslint` across all workspace packages, paired with Prettier at the repository root.

4. **Asset Manifest & `scripts/fetch-assets.sh`**
   - Verified `https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/lottie.json` returns HTTP `200` with valid Lottie JSON before scripting it for `lottie/fire-streak.json` (CC BY 4.0).
   - Left all non-deterministic / portal-gated third-party assets (LottieFiles, Pixabay, Kenney, Mixkit, Haikei, Transparent Textures, unDraw) as explicit TODO entries with exact destination paths and source URLs per §6.1 and Phase 0 instructions.
   - Ignored downloaded asset payloads under `apps/web/public/assets/*/*` in `.gitignore` (keeping `.gitkeep`) while ensuring all UI renders graceful CSS/SVG/silent fallbacks when files are absent.

## Phase 1 — Design System and Base Components

1. **Typography & Tailwind v4 Tokens**
   - Loaded `Lilita One` (display), `DM Sans` (UI/body), and `Space Mono` (PINs/timers/scores) via `next/font/google`, mapped to `--font-display`, `--font-sans`, and `--font-mono` inside Tailwind CSS v4 `@theme inline`.
   - Matched `@dicebear/core@^9.4.3` to `@dicebear/collection@^9.4.3` (`funEmoji`, `bottts`, `thumbs`) so player avatars render deterministically offline without external runtime requests.

2. **`/_design` App Router Segment**
   - Placed the Phase 1 visual QA showcase in `apps/web/app/%5Fdesign/page.tsx` because Next.js App Router treats raw `_folder` names as private non-routable directories unless URL-encoded (`%5F`). The route returns `notFound()` in production unless `NEXT_PUBLIC_ENABLE_DESIGN_ROUTE=1`.

3. **Zero-Crash Asset & Audio Fallbacks**
   - `LottieSlot` fetches `/assets/lottie/<name>.json` once into a module cache and falls back to a chunky Neo-brutalist sticker icon when a file is absent.
   - `lib/sound.ts` wraps Howler with first-gesture WebAudio unlock, `localStorage` mute state (`quizblast:muted`), and `onloaderror` silent caching so missing MP3 slots never throw or block gameplay.
