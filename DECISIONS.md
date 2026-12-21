# Architectural & Implementation Decisions

This log records technical choices made whenever `project.md` leaves implementation details open.

## Phase 0 - Scaffolding and Asset Manifest

1. **Runtime & Workspace Tooling**
   - Standardized on Node.js 22 LTS (`>=20.9.0`) and `pnpm` workspaces (`frontend`, `backend`, `packages/*`) so Next.js 15+ App Router, Tailwind CSS v4, and Fastify v5 run cleanly.
   - Root `pnpm dev` uses `concurrently` to boot `@quizblast/web` (`http://localhost:3000`) and `@quizblast/server` (`http://localhost:4000`) side-by-side.

2. **Shared Package Consumption (`@quizblast/shared`)**
   - `packages/shared` exports TypeScript source directly via `"exports": { ".": "./src/index.ts" }` during development (`tsx` on server, `transpilePackages: ["@quizblast/shared"]` in Next.js) and builds to `dist/` for production verification.

3. **ESLint & Formatting**
   - Configured ESLint v9 flat config (`eslint.config.mjs`) with `typescript-eslint` across all workspace packages, paired with Prettier at the repository root.

4. **Asset Manifest & `scripts/fetch-assets.sh`**
   - Verified `https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/lottie.json` returns HTTP `200` with valid Lottie JSON before scripting it for `lottie/fire-streak.json` (CC BY 4.0).
   - Left all non-deterministic / portal-gated third-party assets (LottieFiles, Pixabay, Kenney, Mixkit, Haikei, Transparent Textures, unDraw) as explicit TODO entries with exact destination paths and source URLs per §6.1 and Phase 0 instructions.
   - Ignored downloaded asset payloads under `frontend/public/assets/*/*` in `.gitignore` (keeping `.gitkeep`) while ensuring all UI renders graceful CSS/SVG/silent fallbacks when files are absent.

## Phase 1 - Design System and Base Components

1. **Typography & Tailwind v4 Tokens**
   - Loaded `Lilita One` (display), `DM Sans` (UI/body), and `Space Mono` (PINs/timers/scores) via `next/font/google`, mapped to `--font-display`, `--font-sans`, and `--font-mono` inside Tailwind CSS v4 `@theme inline`.
   - Matched `@dicebear/core@^9.4.3` to `@dicebear/collection@^9.4.3` (`funEmoji`, `bottts`, `thumbs`) so player avatars render deterministically offline without external runtime requests.

2. **`/_design` App Router Segment**
   - Placed the Phase 1 visual QA showcase in `frontend/app/%5Fdesign/page.tsx` because Next.js App Router treats raw `_folder` names as private non-routable directories unless URL-encoded (`%5F`). The route returns `notFound()` in production unless `NEXT_PUBLIC_ENABLE_DESIGN_ROUTE=1`.

3. **Zero-Crash Asset & Audio Fallbacks**
   - `LottieSlot` fetches `/assets/lottie/<name>.json` once into a module cache and falls back to a chunky Neo-brutalist sticker icon when a file is absent.
   - `lib/sound.ts` wraps Howler with first-gesture WebAudio unlock, `localStorage` mute state (`quizblast:muted`), and `onloaderror` silent caching so missing MP3 slots never throw or block gameplay.

## Phase 2 - Shared Contracts and Pure Game Logic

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

## Phase 3 - Realtime Server (Socket.IO) + HTTP API

1. **Realtime Transport & Auth**
   - Socket.IO handlers live in `backend/src/socket.ts` attached to Fastify's HTTP server. Every incoming payload is validated with Zod from `@quizblast/shared`; malformed payloads are ignored/rejected.
   - Host identity is bound to the socket by `room:create` (issuing `hostToken`) or `room:rejoin { hostToken }`; players/spectators by `room:join` / `room:rejoin { playerId, reconnectToken }`. Host-only controls reject sockets without the host binding.
   - Per-socket token bucket rate limiter (capacity 60, 30 refills/sec) protects all state-changing events and emits `error { code: "rate_limited" }`.

2. **Safe Broadcast Rules**
   - `question:show` broadcasts only `PublicQuestion` (no `correct` field).
   - `question:progress` sends `answeredIds` only to host/spectator sockets; players receive `{ answeredCount, totalPlayers }`.
   - `question:result` sends full `perPlayer` rows to host/spectators and only `{ questionIndex, correct, distribution, you }` to each player.
   - `leaderboard:update` is pushed right after every question result and again on entering the leaderboard phase, with `you` included only on player sockets.

3. **Persistence (`Postgres + Drizzle` with dev fallback)**
   - Drizzle schema and SQL migration (`backend/src/db/schema.ts`, `src/db/migrations/0000_init.sql`) define `quizzes`, `questions`, `games`, `game_players`, `game_answers`.
   - When `DATABASE_URL` is set, `PostgresQuizStore` + `ensurePostgresSchema` are used automatically. When `DATABASE_URL` is unset (e.g., quick local dev/tests without Docker), the server falls back to `MemoryQuizStore` and logs a warning; no quiz functionality is blocked.

4. **Bot Simulator (`scripts/bots.ts`)**
   - Supports `pnpm bots -- --code <6-digits> --count <N>` to join a live room, and `pnpm bots -- --demo --count <N>` to create a demo 5-question quiz, host the room, drive transitions, and finish a full headless game with N bots.

## Phase 4 - Host: Quiz Creator and Library

1. **Host Identity & Room Handoff**
   - Host identity uses a random `ownerKey` persisted in `localStorage` under `quizblast:ownerKey`. Host room tokens are stored under `quizblast:host:<code>`.
   - "Host This" (in both the creator and library) saves the quiz, connects the shared Socket.IO client, emits `room:create`, stores `hostToken`, and routes to `/host/[code]` where the host rejoins with `hostToken`.
   - Server base URL comes from `NEXT_PUBLIC_SERVER_URL` with default `http://localhost:4000`.

2. **Creator Ergonomics**
   - `/host/new` uses `@dnd-kit/core` + `@dnd-kit/sortable` for drag-and-drop (and keyboard) question reordering, Zod validation via `QuizCreateSchema`, an animated player-preview phone mock, and debounced `localStorage` autosave (`quizblast:draft:new` for new quizzes, `quizblast:draft:<quizId>` when editing via `?edit=<quizId>`).
   - Default new questions have 4 answer slots (removable down to 2, addable up to 4), single-choice marking via colored shape buttons, and a 5–120s answer clock slider (step 5s).
   - Deleting from `/host/library` uses an inline two-step confirmation rather than `window.confirm`, and `/host/library` handles empty state with `img/empty-quizzes.svg` plus a geometric fallback when the asset is absent.

3. **Shared Package Resolution in Next.js**
   - `frontend/next.config.ts` sets webpack `resolve.extensionAlias` mapping `.js` imports to `.ts`/`.tsx` so `transpilePackages: ["@quizblast/shared"]` resolves NodeNext-style `.js` relative imports inside the shared package during both dev and production builds.

## Phase 5 - Join Flow and Lobby

1. **Extra `game:podium` Event**
   - Added `game:podium` (carrying the same podium/leaderboard/stats payload as `game:ended`) to the shared events/schema and server broadcaster so clients can render the PODIUM phase before the host advances to ENDED. Rejoin snapshots during PODIUM also include the podium payload.
   - `leaderboard:update` is emitted when the room actually enters LEADERBOARD (not immediately after `question:result`), keeping QUESTION_RESULT and LEADERBOARD screens unambiguously distinct on every client.

2. **Web Socket Store & Clock Sync**
   - `lib/store.ts` is a Zustand store synced from `room:state` plus every server event; `lib/roomEvents.ts` wires one shared Socket.IO client and validates every incoming payload with the shared Zod schemas.
   - `useRoomRejoin` re-emits `room:rejoin` on initial mount and on every Socket.IO reconnect (`connect` event), so dropped sockets rebind the participant's new socket id and receive a fresh `room:state` snapshot.
   - `lib/clock.ts` sends 5 sequential `time:ping`s on connect and every 30s, selects the lowest-RTT sample, computes `offset = serverNow + rtt/2 - receiveTime`, and exposes `useCountdownRemaining` driven by `requestAnimationFrame`.

3. **Join Flow & Lobby UX**
   - Landing validates 6-digit codes through `GET /rooms/:code/check` before routing to `/join/[code]`; `/join/[code]` picks a nickname + DiceBear sticker avatar and calls `room:join`, saving `{ playerId, reconnectToken, name, avatarSeed, role }` in `localStorage` under `quizblast:player:<code>` before navigating to `/play/[code]`.
   - Refreshing `/play/[code]` reads that stored session and emits `room:rejoin`, restoring the lobby seamlessly without re-entering the code or name.
   - Host lobby shows the pulsing code, QR code (`qrcode.react` → `${origin}/join/<code>`), NumberFlow player counter, animated player pops with `join-pop` sounds, lobby music loop, Start button, and live `host:settings` toggles for auto-advance and per-round leaderboard.
   - Client-side nickname validation enforces 1–20 chars and a safe charset; duplicate names are resolved server-side (`Sam` → `Sam 2`).

4. **Playwright Setup for Browser QA**
   - Installed `@playwright/test` + Chromium and added `playwright.config.ts` (starts server + web dev servers) and `e2e/lobby.spec.ts`, verifying the full create → host → 2-player join → duplicate rename → refresh-rejoin flow.

## Phase 6 - The Game Loop UI (Core Experience)

1. **Host Screens & Controls**
   - `HostGameScreens` maps room phases to dedicated screens: GSAP-driven 3-2-1-GO countdown with per-number color flips; projector-first question screen with word-stagger question reveal, image flip-in, alternating tile slide-ins, synced `TimerBar`, last-5s `timer-loop` sfx, and live "who's locked in" avatar slots; result screen with drumroll → reveal, wrong-tile shrink/fade, correct-tile glow pulse, and spring `scaleY` distribution bars; leaderboard with Motion `layout`/`layoutId` reordering, NumberFlow score counters, arrow deltas, `rank-swap` sfx, and crown Lottie for #1; podium with GSAP sequence rising 3rd → 2nd → 1st, dropping avatars, medal Lotties, `confetti-cannon`/canvas-confetti bursts, `fanfare` sfx, text-shine winner name, and staggered rest-of-pack list.
   - Host advances transitions via explicit control buttons (`Reveal Answer`, `Show Leaderboard`/`Next Question`/`To the Podium`, `Wrap It Up`) emitting `host:next`; server `autoAdvance` setting still works independently.

2. **Player Screens**
   - `PlayerGameScreens` handles mobile-first countdown, question, result, leaderboard, and podium/ended screens.
   - Question taps optimistically lock the UI (`markAnsweredLocally`), play `answer-lock` sfx, call `navigator.vibrate(30)` when available, submit `answer:submit`, and display "Locked in! Waiting…" with loading Lottie; rejected `answer:ack` messages are surfaced politely. Results show full-screen green/red color wash, check/cross Lottie, counting `+points` via NumberFlow, streak fire Lottie + multiplier badge, correct-answer card, and confetti burst on correct; leaderboards highlight "you" with rank-change callouts; final screens show placement, score, and top-3 podium.

3. **Synced Timing & Reduced Motion**
   - `useServerClock` + `useCountdownRemaining` drive countdown and timer screens with server-clock epoch timestamps via `requestAnimationFrame`. `CountdownScreen` exposes `data-remaining-ms` for the e2e sync check (observed spread < 100ms across host + 2 browser devices).
   - All motion-heavy screens respect `prefers-reduced-motion`: GSAP timelines degrade to fades, confetti is suppressed, word/tile staggers collapse to fades, and Lottie animations don't autoplay/loop.

4. **Global Route Transitions & Parallax**
   - Added `app/template.tsx` route transition (spring slide/fade + `transform`-only sun color wipe, disabled under reduced motion) and pointer parallax on `FloatingShapes` landing shapes.
   - Added `e2e/full-game.spec.ts`: 2-question UI-created quiz hosted in browser, 2 browser players + 5 Socket.IO bots, verifying synced countdown, locked-in state, correct/wrong results, streak ×2, leaderboard, podium, and ENDED flow.

## Phase 7 - Robustness and MVP Hardening

1. **Server Hardening Tests (`backend/src/hardening.test.ts`)**
   - Verified `MemoryStore` TTL GC (ended rooms expire after 15 min, idle hostless rooms after 30 min, active rooms survive) and that `Room.dispose()` cancels pending host auto-pause/abandon timers.
   - Added Zod malformed/unknown payload fuzzing across all socket events, per-socket token-bucket rate-limit verification (abusive socket gets `rate_limited`, fresh socket unaffected), late-join mid-question starting at 0 and scoring on the active question, and `room_not_found` / `room_ended` error handling.

2. **Browser Network Chaos Tests (`e2e/chaos.spec.ts`)**
   - Host refresh mid-question reconnects with stored `hostToken`, restores the active question snapshot, and does not pause/block players during a fast refresh.
   - Player network drop is simulated by capturing the browser WebSocket via an init script, toggling offline, and closing the socket; the reconnect overlay appears, Socket.IO auto-reconnects, `useRoomRejoin` restores the seat/state, and answering still works.
   - Background tab switch + frozen main-thread loop still allow answering and result rendering.
   - Late player enters mid-QUESTION_ACTIVE through the landing → join UI and plays immediately.

3. **Accessibility Polish**
   - Added global `:focus-visible` fallback outline and `-webkit-text-size-adjust: 100%` in `globals.css`; `TimerBar` exposes `aria-valuetext`; `CountdownScreen` announces 3-2-1-GO via `role="status" aria-live="assertive"`; player/host result screens announce outcomes and revealed answers via polite live regions; answer tiles always pair color with distinct shape + accessible labels.
   - Added `e2e/a11y.spec.ts` verifying reduced-motion landing + keyboard PIN entry with zero page errors, and join page labels, keyboard-toggleable `aria-pressed` avatar buttons, and accessible validation alerts.

4. **MVP Checklist & Tag**
   - All 8 MVP items in `project.md` §1 are now verified and checked; `pnpm test` (43 tests) and `pnpm e2e` (7 Playwright tests, `workers: 1`) pass. Phase 7 commit tagged `mvp`.

## Phase 8 - Brownie: Host Controls + Answered Indicators Polish

1. **Host Control Bar (`HostControlBar`)**
   - Fixed bottom-left control dock (`role="toolbar" aria-label="Host controls"`, `z-[70]` so it stays reachable above the paused overlay) shown on LOBBY, COUNTDOWN, QUESTION_ACTIVE, QUESTION_RESULT, and LEADERBOARD phases.
   - Controls: contextual `Pause`/`Resume` (emits `host:pause`/`host:resume`), `Skip Question` with animated confirm popover (`host:skip`), lobby-only `Lock Room`/`Unlock Room` toggle (`host:lock`), `Players` roster modal with per-player animated `Kick` → `Yes, kick` confirm (`host:kick`), and `End Game` with animated `Yes, End` confirm (`host:end`). All action buttons respect reduced motion (fade instead of spring/rotate).

2. **Kicked & Paused Player Experience**
   - Kicked players receive `player:kicked`, have their socket removed from the room channel, and see the friendly "You got yeeted!" screen with a `wrong` sfx and `Back Home` action.
   - `PausedOverlay` now distinguishes manual `host_paused` ("Game paused!") from `host_disconnected` ("Host stepped away!") and renders a `Resume Game` button for the host inside the overlay, in addition to the control bar Resume button. Server pause/resume shifts `endsAt` and freezes timers on both host and players.
   - Host lobby displays a `Room Locked` badge and locked copy; the landing/join flow rejects codes for locked rooms via the server check.

3. **Answered Indicators Polish**
   - Host question screen "Who's locked in" now renders fixed slots per player: unanswered slots show a dashed placeholder with the player's initial, and answered slots pop the player's avatar into place with a spring + check badge (`AnimatePresence mode="wait"`). Player names appear under slots.
   - Answered count uses a `Typewriter` component (`"X / Y answered"`) with a screen-reader live region announcing the final count; reduced motion shows the full string immediately.

4. **Verification**
   - Added `e2e/host-controls.spec.ts` covering lock/unlock (including landing rejection of a locked room), roster kick + "You got yeeted!" screen, pause/resume overlays on host and player, ending a game early with confirm, and skip question with cancel + confirm jumping to the next question.

## Phase 9 - Brownie: More Question Formats

1. **Schemas & Draft Model**
   - `QuizQuestionInputSchema` now requires `imageUrl` for `type: "image"` questions, keeps `tf` at exactly 2 options, single-answer types at 1 correct index, and allows `multi` with 1+ correct indices (validated against option bounds).
   - Creator `DraftQuestion` refactored to `{ type, correctIndices[], imageUrl }`; `migrateStoredDraft` transparently migrates legacy autosaved drafts that used `correctIndex`.

2. **Creator UI (`QuestionEditorCard`, `QuizPreviewCard`)**
   - Each question card has a chunky format selector: `MCQ`, `True / False`, `Multi-select`, `Image`.
   - True/False fixes options to `["True", "False"]` (two giant answer choices); Multi-select lets authors toggle multiple correct shape buttons (last one locked); Image shows an upload/replace/remove control with thumbnail preview and validation.
   - Live player preview renders the active format: 2-option TF tiles, multi-select check indicators and multiple picks, uploaded image flip-in preview, and type tags (`MULTI-SELECT`, `TRUE / FALSE`, `PICTURE`).

3. **Image Uploads (`POST /uploads`)**
   - Added `@fastify/multipart` + `@fastify/static` in `backend/src/http/uploads.ts`. Accepts PNG/JPEG/WEBP/GIF up to 4MB, rejects other MIME types (415) and oversized files (413), stores files under `backend/uploads/` (configurable via `UPLOADS_DIR` / `uploadsDir`), and serves them at `/uploads/<filename>`.
   - Web resolves server-relative `/uploads/...` URLs through `resolveMediaUrl()` (using the configured server origin) in creator previews, host question screen, and player question screen.

4. **Gameplay UIs**
   - Player question screen handles True/False (two giant stacked tiles), Multi-select (toggle tiles with `multiSelect`, selected count, "Lock It In" button disabled until 1+ picks, optimistic lock + haptics + `answer:submit {choice[]}`), and Image (flip-in image with `onError` fallback).
   - Host question screen shows format badges (`True or False`, `Select all that apply`, `Picture Round`), giant TF tiles, and flip-in question image. Host result screen already supports multiple correct tiles and distribution bars; player result shows all correct answers.

5. **Verification**
   - Added `backend/src/http/uploads.test.ts` (PNG upload + static serving + content equality, unsupported MIME rejection, >4MB rejection).
   - Added `e2e/question-formats.spec.ts`: host creates TF + multi-select + image (with real UI upload) quiz, player joins, plays all three formats through to podium including `Lock It In`, correct streak, and loaded image (`naturalWidth > 0`) on both host and player.

## Phase 10 - Brownie: Spectator Mode and Private/Public Rooms

1. **Password Hashing & Room Settings**
   - Installed pure-JS `bcryptjs`; passwords are hashed with bcrypt (cost 10) in `socket.ts` on `room:create` and `host:settings` before ever reaching `Room`; plaintext is never stored on the Room or its settings. `Room.verifyPassword(password)` is now async `bcrypt.compare`.
   - `Room` now supports `hasPassword()`, `getPasswordHash()`, `setPasswordHash(hash)`, and `updateSettings({ autoAdvance, showLeaderboardEachRound, isPublic })`; `host:settings` accepts `isPublic` and `password` (string to set/replace, `null`/empty to clear) and emits updated `lobby:update` with `hasPassword`.
   - Host Lobby settings gained a `Public room` toggle (lists/unlists on `/browse`) and a Room password set/clear control showing `Password On` / `Open Door` badges; `HostLobby` header shows `Public on /browse` and `Room Locked` badges.

2. **Public Room Browser (`/browse`)**
   - Added `PublicRoomListingSchema` to shared contracts and `listPublicRooms()` in `lib/api.ts`.
   - `app/browse/page.tsx` renders `BrowseClient`: animated neo-brutalist room cards with phase badge, room code, password/locked badges, live NumberFlow player + spectator counts, empty state CTA, manual Refresh, and 5s auto-refresh polling; each card links to `/join/<code>`.

3. **Join Flow Updates**
   - Landing PIN check no longer blocks password-protected rooms (routes to `/join/[code]`).
   - Join page adds an accessible `Join as` role toggle (`I'm Playing` / `Just Watching`), conditional `Room password` field when `requiresPassword` is true (client validation + server error surfacing for `password_required` / `invalid_password`), optional nickname for spectators (auto-generates `Watcher NNN`), and routes spectators to `/spectate/[code]`.
   - `/play/[code]` redirects spectator sessions to `/spectate/[code]`.

4. **Spectator Mode UI**
   - New `/spectate/[code]` route with `SpectatorRoomClient` reusing stored session/rejoin/clock sync wiring, and dedicated screens:
     - Lobby: front-row badge, live player + spectator counters, rotating spectator tips.
     - Question: read-only answer tiles (disabled), timer, question/image flip-in, and a **Live answers** panel driven by new `question:progress.liveDistribution` counts sent only to host/spectator sockets (also included in host/spectator snapshots).
     - Result: drumroll reveal, correct/wrong tiles, spring distribution bars, "Quickest thinkers" list from `perPlayer`.
     - Leaderboard (layout-animated top 10) and Podium/Ended screens with confetti/fanfare and Back to Browse/Home actions.
   - Host lobby shows a separate spectator counter pill (`N watching`) alongside the player counter; server `Room.getLiveDistribution()` computes per-option counts.
   - Spectators remain blocked from answering server-side (`answer:ack { accepted:false, reason:"spectator" }`).

5. **Verification**
   - Added `backend/src/publicRooms.test.ts`: asserts bcrypt hash prefix, no plaintext on Room/settings, join gating for missing/wrong password, password rotation + clearing, public listing toggling, and spectator counter/progress live distribution/oversized spectator answer rejection.
   - Added `e2e/spectator-browse.spec.ts`: private-by-default `/browse` check, public toggle + password set, browse card discovery, wrong vs correct password join, spectator join via role toggle, separate host counters, read-only spectator question, live distribution bar update while question stays active, result reveal, and spectator leaderboard.

## Phase 11 - Brownie: History and Analytics

1. **Persistence Layer (`HistoryStore`)**
   - Added `backend/src/history/analytics.ts` with pure `buildGameSummary` / `computeGameAnalytics` functions: per-player rank/score/correct count/accuracy/average response time (submitted answers only)/answered count; hardest questions sorted by accuracy ascending then slower average response; game-level average accuracy, average response time, winner, question count.
   - `MemoryHistoryStore` (fallback without `DATABASE_URL`, consistent with earlier phases) and `PostgresHistoryStore` (Drizzle) implement `HistoryStore`: `saveGame`, `listGamesByOwner`, `getGameAnalytics(gameId, ownerKey)`, `getPlayerHistory(playerId)`. Added a `total_questions` column to the Drizzle `games` schema + migration/INIT_SQL (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`).
   - `Room.start()` stamps `gameStartedAt`; `Room.buildPersistableGame()` exports a full player × question answer matrix (using `responseMs: -1` + empty choice for unanswered/skipped questions) with question prompt snapshots. The socket broadcaster persists exactly once per room (tracked via `WeakSet<Room>`) when `game:ended` fires for a game that actually started.
   - No live PostgreSQL/Docker is available in this environment, so runtime verification exercises `MemoryHistoryStore`; `PostgresHistoryStore` shares the same interface, Drizzle schema, and analytics functions.

2. **History REST API**
   - `GET /history?ownerKey=` → hosted game summaries; `GET /history/:gameId?ownerKey=` → owner-scoped game analytics; `GET /history/player/:playerId` → player placement/score/accuracy/avg response plus hardest question for their game (404 when unknown). All responses validated with shared Zod schemas (`HistoryGameSummarySchema`, `HistoryGameAnalyticsSchema`, `PlayerHistoryResponseSchema`).

3. **`/history` Web Experience + Recharts**
   - Installed `recharts`. `HistoryClient` has `Hosted Games` and `Games You Played` tabs:
     - Hosted Games: animated past-game cards, stat summary cards (players, avg accuracy, avg response time, questions), two Recharts `BarChart`s styled with thick ink strokes/fills and flat palette colors (`Final Scores` and `Hardest Questions - Accuracy`), ordered hardest-question list with prompts/accuracies/avg response, and a per-player stats table with DiceBear avatars.
     - Games You Played: `lib/playedGames.ts` stores finished games in `localStorage` (`quizblast:playedGames`, deduped by `playerId`) via `PlayerPodiumScreen` when the game reaches PODIUM/ENDED, then enriches each entry from `/history/player/:playerId` with placement, accuracy, average response time, correct/total, and hardest question; graceful local fallback message when a server record is gone.
   - Added entry points from Landing, Host Library, Host Podium ENDED footer, and Player Podium ENDED footer.

4. **Verification**
   - Added `backend/src/history.test.ts`: full 2-question game flow with answered + unanswered questions, verifies persisted summary, ownership guards, hardest-question ordering, per-player accuracy/avg response, player history endpoint, and no duplicate persistence.
   - Added `e2e/history.spec.ts`: complete UI game where Sam gets Q1 right and Q2 wrong, host opens `/history` to see Recharts SVGs, 50% accuracy, hardest ordering (`What is 2 + 2?` 0% before Q1 100%), per-player table; player records the game and opens `View History` to see placement/accuracy/avg response/hardest question.

## Phase 12 - Brownie: Redis + Docker

1. **Room Serialization & `RedisStore`**
   - Added `Room.exportSerializableState()` / `Room.fromSerializableState(state, timers, onEvent)` capturing full game state (participants, answers map, phase timers, settings, password hash, results).
   - `RedisStore` implements `RoomStore` on top of a small `RedisLike` interface: rooms are stored at `quizblast:room:<code>` as `{ version: 1, savedAt, state }` JSON with a 24h TTL (`SET ... EX`). `get()` checks the raw Redis value against the cached copy before returning a cached `Room`, rehydrating a fresh `Room` when another instance updated Redis. `listPublicRooms` / `values` / `gc` read room keys fresh from Redis; GC also deletes the owner lock key.
   - Socket handlers/room broadcaster persist mutated rooms (`roomStore.set`) after events/actions, and `ensureBroadcaster` re-attaches the room event listener to rehydrated rooms.

2. **Socket.IO Redis Adapter & Room-Owner Lock**
   - When `REDIS_URL` is set, the server creates dedicated Redis connections for pub/sub and attaches `@socket.io/redis-adapter`; `RoomOwnerLock` implements `SET quizblast:room:<code>:owner <instanceId> NX PX 5000`, owner-checked renew/release and a 2s heartbeat with `onLost` callback (acquired on room create, auto-cleaned when lost). The adapter uses room-targeted broadcasts (`<code>:host`, `<code>:spectators`, `<code>:players`, `<code>:player:<id>`) so host/spectator/player-scoped events route correctly across replicas.
   - Without `REDIS_URL` the server continues using `MemoryStore`.

3. **Production Build & Containers**
   - `packages/shared` now exports built `dist/` JS + declarations (tests excluded from build); server production build uses `backend/tsconfig.build.json` (`rootDir: src`, excludes tests) producing a clean `dist/index.js` that resolves `@quizblast/shared` at runtime. Added root `tsconfig.json` paths so `scripts/bots.ts` still runs from TS source via `tsx`. Verified `node backend/dist/index.js` boots and `GET /health` returns ok.
   - `frontend/next.config.ts` enables `output: "standalone"` with monorepo `outputFileTracingRoot`.
   - Added multi-stage, non-root (`USER node`) `backend/Dockerfile` and `frontend/Dockerfile`, `docker/nginx.conf` (sticky `ip_hash` upstream with WebSocket upgrade headers for port 4000), `docker-compose.yml` (postgres, redis, 2-replica server with shared uploads volume + healthcheck, nginx sticky proxy, web on 3000), `.env.example`, and `.dockerignore`.
   - Added `README.md` with Docker quickstart (`docker compose up --build` → http://localhost:3000), local dev, env vars, Mermaid architecture diagram, route map, full Socket.IO event protocol table + REST API, scoring/clock/reconnect notes, scripts/testing and project structure. Logged Recharts in `CREDITS.md`.

4. **Verification & Environment Note**
   - Added `RedisStore.test.ts` and `RoomOwnerLock.test.ts` using an in-process `FakeRedis` (`RedisLike`): serialization roundtrip across two simulated instances, TTL set, public listing, GC expiry, corrupted payload handling, mutual exclusion, ownership transfer, heartbeat renewal/expiry and `onLost`.
   - **Limitation:** Docker, Redis server and PostgreSQL binaries are not present in this agent environment, so `docker compose up --build` and live two-replica verification could not be executed here. Compose YAML was parsed successfully, production builds + compiled server entrypoint were smoke-tested, and all unit/integration/e2e tests run against the in-memory/Postgres-interface fallbacks. Running `docker compose up --build` on a machine with Docker is the remaining manual check.

## Post-MVP Redesign - Dark Illustrated Neon Playground

This direction explicitly supersedes the Phase 1–12 neo-brutalist look described in `project.md` §5 (thick ink outlines, hard offset shadows, Lilita One display type). All application behaviour, routes, accessible labels/roles, and product copy remain unchanged.

1. **Visual Direction**
   - Replaced the cream neo-brutalist paper look with a dark, cinematic playground: deep ink-violet canvas, user-supplied photography darkened behind every screen, cream crayon-style outlines, chunky asymmetric radii, speech-bubble question panels with comic tails, juicy lozenge answer tiles, paper-note stickers, marker squiggle underlines, and subtle SVG doodles.
   - Removed the "generic AI dashboard" pattern of uniform glass boxes, rounded pills, and tiny uppercase mono captions: badges are now offset-shadow sticker tags, buttons are chunky cream-bordered blocks with hard colored under-shadows, panels use hand-drawn double/dashed outlines or bright paper textures, and helper copy uses normal display/sans hierarchy instead of muted micro-labels.
   - Added `components/fx/Doodles.tsx` (squiggles, sparkles, bolts, starbursts) and `components/game/QuestionBubble.tsx` (toned speech bubbles with tails) so the illustrated language is reusable and consistent.

2. **Typography**
   - Final type pairing: **Bricolage Grotesque** (display, quirky editorial character), **Figtree** (body/UI, calm and legible), and **Space Mono** (PINs, timers, codes, scores) via `next/font/google`.
   - Iterations that led here: Sora/DM Sans (too clinical/AI) and Baloo 2/Nunito (too loud/cartoonish) were discarded; the shipped pairing stays playful without shouting.
   - Logged in `CREDITS.md`; README font note updated.

3. **User-Supplied Photo Backdrops**
   - Optimized all nine user-supplied Pexels photos from `img/` into WebP (~0.5 MB total) under `frontend/public/assets/img/quiz/` and mapped them in `components/fx/DynamicBackdrop.tsx`:
     - Landing / `_design`: `neon-shards.webp`
     - Join + room lobbies: `glass-folds.webp`
     - Creator/library: `golden-forest.webp`
     - Browse/history: `midnight-blocks.webp`
     - Countdown: `crimson-blocks.webp`
     - Live questions: rotates `golden-forest` → `misty-forest` → `midnight-blocks` → `prism-cubes` by question index
     - Result reveal: `dusk-ridge.webp`
     - Leaderboard: `prism-cubes.webp`
     - Podium/ended: `sunset-peaks.webp`
   - Each backdrop is darkened with a radial/linear veil so text, bubbles, and charts stay high-contrast; crossfades respect reduced motion. `.gitignore` explicitly tracks the WebP set and `CREDITS.md` logs every source file/photographer/Pexels license link.

4. **Design Tokens & Motion**
   - `globals.css` now exposes dark/cream/neon tokens, legacy `.bg-*` surface remaps, `.btn-*`, `.answer-tile*`, `.speech-bubble` tones, `.paper-card`, `.badge-sticker`, `.doodle-panel`, `.qr-plate`, and `.text-gradient` utilities.
   - Performance pass after e2e sync testing: ambient glows use lightweight radial gradients with compositor-transform drift (no fullscreen `blur(120px)` filters), grain is a CSS SVG noise data URI without `mix-blend-mode`, and route scroll resets in `app/template.tsx`; this keeps countdown sync spread well under the 100 ms e2e threshold.
   - Reduced-motion handling retained across GSAP, Motion, confetti, Lottie autoplay, text shine, and ambient drift.

5. **Screen & Component Refinements**
   - Core primitives rewritten: `Button`, `Badge`, `Card`, `Input`, `PinInput`, `SoundToggle`, `AnswerTile`, `TimerBar`, `ScoreboardRow`, `CountdownScreen`, `PausedOverlay`, `LottieSlot` fallbacks, `Avatar`, `FloatingShapes`, `GrainOverlay`.
   - Key screens restyled: landing, join, host lobby, host/player/spectator question, result, leaderboard and podium screens, player/spectator lobbies, quiz creator + preview, library, public browse, history (Recharts axes/tooltips/bars updated for dark surfaces), and `/_design`.
   - Mobile/desktop usability fixes: 6-digit PIN stays on one row at 390px, bottom-right sound toggle no longer overlaps host actions or footer copy, host control dock gets safe bottom clearance, and desktop player questions sit in a centered max-width column.
   - `next.config.ts` disables the dev indicator so it no longer covers host controls during local QA.

6. **Verification**
   - `pnpm format`, `pnpm lint`, `pnpm typecheck`, production `pnpm build`.
   - 54 Vitest unit/integration tests pass (with `.env` cleared: `DATABASE_URL= REDIS_URL= UPLOADS_DIR=/tmp/opencode/test-uploads pnpm test`, since local `.env` points at container-only Postgres/Redis).
   - 12 Playwright e2e specs pass against fresh dev servers (`NEXT_PUBLIC_SERVER_URL=http://localhost:4100` + local config targeting port 3100; default ports 3000/4000 were occupied by pre-existing Docker containers in this environment).
   - Visual QA screenshots captured for desktop + mobile landing, creator, join, lobbies, browse, countdown, question, paused overlay, results, leaderboards, podiums, history, empty states, and `/_design`.

## Phone Join / LAN Networking Fix

1. **Root Cause**
   - Opening the host screen on `http://localhost:3000` produced QR/join links containing `localhost`, which on a phone points at the phone itself.
   - The production web bundle baked `NEXT_PUBLIC_SERVER_URL=http://localhost:4000`, so even when the phone loaded the web page via the computer's LAN IP (`http://192.168.1.73:3000`), browser fetches and Socket.IO still targeted `localhost:4000`.
   - The server's CORS allowlist only contained `http://localhost:3000`, blocking LAN-origin API preflights and Socket.IO handshakes (`204` without `access-control-allow-origin`).

2. **Fixes**
   - `frontend/lib/config.ts`: `getServerUrl()` now rewrites a loopback `NEXT_PUBLIC_SERVER_URL` host (`localhost`/`127.0.0.1`) to `window.location.hostname` whenever the page itself was opened via a LAN IP or hostname, preserving the API port. Added optional build-time `NEXT_PUBLIC_PUBLIC_URL` (`getPublicWebUrl()`) for fixed QR/join origins behind tunnels or custom domains.
   - `backend/src/http/origin.ts` (+ unit tests): CORS check now allows explicit `CORS_ORIGIN` entries (including `*`) plus localhost and private LAN hostnames (`192.168.x.x`, `10.x`, `172.16–31.x`, `.local`, IPv6 ULA/link-local). Wired into both `@fastify/cors` and Socket.IO via an origin callback.
   - `HostLobby`: join origin uses `NEXT_PUBLIC_PUBLIC_URL` when set, otherwise `window.location.origin`; when opened on localhost it requests `/api/lan-origins` and uses the detected LAN origin (`http://<lan-ip>:3000`) for the QR code and join link automatically (no warning needed).
   - `frontend/lib/lanOrigins.ts` + `frontend/app/api/lan-origins/route.ts`: enumerates `os.networkInterfaces()`, keeps private IPv4 LAN addresses, filters loopback/Docker/VM/virtual bridges, and ranks Wi-Fi/Ethernet adapters first. Docker Compose's `web` service uses `network_mode: host` so the container can see the host's real LAN interfaces.
   - `docker-compose.yml`, `frontend/Dockerfile`, `.env.example`, and `README.md`: pass `NEXT_PUBLIC_PUBLIC_URL`, document LAN phone joining and troubleshooting, and note that Docker builds must be rebuilt with `docker compose up --build -d` after changing build-time `NEXT_PUBLIC_*` values.
   - Verified via Playwright: host opened on localhost gets a QR/join link on `http://192.168.1.73:3100`; a phone-sized player opens that LAN URL, joins, receives a question, and answers over LAN API/Socket.IO; CORS + Socket.IO handshake return LAN `Access-Control-Allow-Origin`. Unit tests cover origin detection + CORS helpers and all pass.

## Directory Restructure - `frontend/` + `backend/`

1. **Layout**
   - Moved `apps/web/` → top-level `frontend/` and `apps/server/` → top-level `backend/`; removed the `apps/` directory. `packages/shared/`, root `e2e/`, `scripts/`, `img/`, and docs remain at the repo root.
   - Updated `pnpm-workspace.yaml` to include `frontend`, `backend`, and `packages/*`; updated `pnpm-lock.yaml` importer keys and relinked workspace dependencies.
   - Updated relative path assumptions:
     - `frontend/tsconfig.json` and `backend/tsconfig.json`: extend `../tsconfig.base.json`, shared path `../packages/shared/src/index.ts`.
     - `frontend/next.config.ts`: `outputFileTracingRoot: path.join(__dirname, "..")` (standalone output now contains `frontend/server.js`).
     - `backend/src/index.ts`: `.env` loading now resolves repo-root `.env` from module location (`../../.env`) plus `../.env` / `.env` candidates from cwd.
     - `backend/src/http/uploads.ts`: default uploads path resolves to `backend/uploads` (unchanged relative math, comment updated).
     - `.gitignore`, `.prettierignore`, `.dockerignore`, `vitest.config.ts`, `scripts/fetch-assets.sh`, Dockerfiles, tests, and docs updated for the new paths.

2. **Independent Docker Environments**
   - Removed the single root `docker-compose.yml` that ran frontend and backend together.
   - Added `backend/docker-compose.yml` (Postgres, Redis, 2× server replicas, nginx sticky proxy on host port 4000) with `backend/Dockerfile` and `backend/nginx.conf`.
   - Added `frontend/docker-compose.yml` (Next.js standalone `web` on host network port 3000) with `frontend/Dockerfile`.
   - Each side builds from its own Compose project; Dockerfile-specific ignore files (`frontend/Dockerfile.dockerignore`, `backend/Dockerfile.dockerignore`) exclude the opposite source tree from the build context, and Dockerfiles only require their own app plus `packages/shared`.
   - Existing host URLs, ports, routes and endpoints are unchanged: web `http://localhost:3000`, API/proxy `http://localhost:4000`, Socket.IO and `/api/lan-origins` behave the same.
   - Docs updated with separate start/stop commands:
     - `docker compose -f backend/docker-compose.yml --env-file .env up --build -d`
     - `docker compose -f frontend/docker-compose.yml --env-file .env up --build -d`

3. **Verification**
   - `pnpm lint`, `pnpm typecheck`, `pnpm test` (67 tests across 13 files), `pnpm build` (standalone emits `frontend/server.js`).
   - Both Compose configs validate via `docker compose ... config -q`.
   - Local dev smoke test after move: `/health`, `/rooms/public`, `/api/lan-origins` (returns `http://192.168.1.73:3100`), and `/`, `/join/:code`, `/browse`, `/history`, `/host/new`, `/host/library` all return 200.

## Public Deployment Readiness (Vercel + backend container host)

- `frontend/next.config.ts` only enables `output: "standalone"` outside Vercel (`process.env.VERCEL ? undefined : "standalone"`), since Vercel manages Next.js output itself while Docker still needs standalone.
- Added `frontend/vercel.json` with `framework: "nextjs"` and an explicit build command that compiles `@quizblast/shared` before `@quizblast/web` (the web app imports the shared package's `dist/`).
- Fixed `frontend/Dockerfile` to also build `@quizblast/shared` before `@quizblast/web`, and made `backend/Dockerfile`'s healthcheck honor the platform's `$PORT`.
- Added [`DEPLOYMENT.md`](./DEPLOYMENT.md) with exact Vercel (root directory `frontend`, include-outside-root enabled, `NEXT_PUBLIC_SERVER_URL`, optional `NEXT_PUBLIC_PUBLIC_URL`, pnpm workspace build) and backend (Render/Docker, Postgres, Redis, `CORS_ORIGIN`, persistent `/app/uploads` disk) setup steps.
- Added `.vercel` to `.gitignore`.
