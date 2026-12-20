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

## Phase 2 — Shared Contracts and Pure Game Logic

1. **Scoring Formula Interpretation (§7.4)**
   - Base speed points are doubled on the documented 500–1000 range: `Math.round(1000 * (1 - (responseMs / timeLimitMs) / 2))`, yielding 1000 at 0ms, 750 at 50% time, and 500 at the time limit. `responseMs` is clamped to `[0, timeLimitMs]`.
   - Answers arriving within `timeLimitMs + 300ms` grace are accepted (scored at the 500-point floor); beyond grace returns `{ accepted: false, late: true }`.
   - Room questions close and finalize at `timeLimitMs + 300ms` so the advertised `endsAt` stays at `startsAt + timeLimitMs` while genuinely allowing the 300ms grace window on the server.
   - Multiple-select uses per-option counts with `fraction = (correctPicked - wrongPicked) / totalCorrect`; streak bonus applies only on an exact match (zero wrong picks).

2. **Pure, Socket-Free `Room` Class**
   - `Room` takes injected `ClockAndTimers` (`systemClockAndTimers` in prod, `FakeClockAndTimers` in Vitest) and emits typed events through an `onEvent` callback so Phase 3's Socket.IO layer can broadcast without game rules depending on sockets.
   - Question payloads & snapshots strip `correct` and never expose other players' result rows to players; `answeredIds` is only included for host/spectator snapshots.

3. **Room Codes & Names**
   - Room codes use 6 digits in the range `100000–999999` via a `randomInt` callback (wired to `crypto.randomInt` in Phase 3) with collision retries.
   - Duplicate player names resolve as `"Sam" -> "Sam 2" -> "Sam 3"`; control characters are stripped and names length-limited to 20 chars.

4. **`RoomStore` & `MemoryStore`**
   - Live game state is behind `RoomStore` with an in-memory `MemoryStore` implementation plus TTL garbage collection for ended rooms (15 min) and idle hostless/empty rooms (30 min).

