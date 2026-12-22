# PROJECT: QuizMeUp - Real-Time Multiplayer Quiz Platform

> **Current implementation note:** This document is the historical phase-by-phase build plan, not a description of the current UI. The shipped app uses the dark neon visual design and the later product decisions recorded in [`DECISIONS.md`](./DECISIONS.md) and [`README.md`](./README.md) (including username/password accounts, the public quiz catalog, split Vercel/backend deployment, and the single-instance backend). References below to the neo-brutalist design, in-memory-only quiz storage, or multi-replica room timers describe the original plan only.

> Working title. Rename freely. This file is the single source of truth for the AI coding agent (Claude Code, Cursor, Copilot agent, etc.).
> **Read the whole file before writing any code. Work phase by phase. Do not skip ahead.**

---

## 0. How the agent must use this file

1. Read sections 1–8 fully (context, rules, design, assets, architecture).
2. Execute **Section 9 phases in order**. After each phase: run the "Done when" checks, commit with message `phase-N: <title>`, then stop and print a 5-line summary before continuing.
3. If something is ambiguous, pick the simplest option that satisfies the MVP, write the decision into `DECISIONS.md`, and keep going. Do not ask the user unless blocked.
4. Never remove or weaken an MVP requirement to save time. Brownie points come only after the MVP is green.

---

## 1. Goal and scope

A Kahoot/Mentimeter-style live quiz game. A **host** creates a quiz and opens a room with a 6-digit code. **Players** (and optional **spectators**) join from their own devices. The host drives the game; every client sees the same question at the same time with a synced countdown; answers are validated on the server; scores depend on correctness and speed; a live leaderboard updates in real time.

### MVP (must all work)

- [x] Create/join rooms via unique 6-digit room code; many concurrent rooms, many players per room.
- [x] WebSocket backend (Socket.IO) handling realtime communication.
- [x] Host dashboard: create quizzes, add MCQ questions, configure per-question timer, start/end games.
- [x] Questions shown simultaneously to all players with a countdown synced across clients.
- [x] Server-side answer validation; only ONE submission per player per question.
- [x] Score = correctness + response time (formula in §7.4).
- [x] Live leaderboard updating as answers come in / after each question.
- [x] Disconnect and reconnect handling without disrupting the game.

### Brownie points (after MVP is green, in this order)

1. Host controls: pause, resume, skip, kick player, lock room
2. Real-time "who has answered" indicators + animations (mostly frontend, cheap, high wow)
3. Question formats: true/false, multiple-select, image-based
4. Spectator mode
5. Private rooms with password + public room browser
6. Quiz history, player stats, analytics
7. Redis session management for horizontal scaling
8. Dockerfile + docker-compose.yml one-command setup

---

## 2. Tech stack (decided - do not substitute without writing to DECISIONS.md)

| Layer              | Choice                                                                                                                                                                                                                                  | Why                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Monorepo           | pnpm workspaces                                                                                                                                                                                                                         | shared types between web and server            |
| Frontend           | **Next.js (latest stable, App Router) + TypeScript**                                                                                                                                                                                    | required                                       |
| Styling            | **Tailwind CSS v4** + CSS variables for design tokens                                                                                                                                                                                   | fast, fully custom look                        |
| Animation          | **Motion** (`motion/react`, formerly Framer Motion) for UI/layout/springs; **GSAP** for timeline sequences (countdown, podium); **canvas-confetti** for confetti; **lottie-react** or **@lottiefiles/dotlottie-react** for Lottie files | industry standard, free                        |
| Audio              | **Howler.js**                                                                                                                                                                                                                           | simple sprite/loop/volume control              |
| Client state       | **Zustand**                                                                                                                                                                                                                             | tiny, good for socket-driven state             |
| Realtime           | **Socket.IO** (client + server)                                                                                                                                                                                                         | rooms, auto-reconnect, Redis adapter available |
| Backend            | **Node.js + TypeScript + Fastify + Socket.IO**, standalone server (NOT inside Next.js)                                                                                                                                                  | Next.js is a bad host for long-lived sockets   |
| Validation         | **Zod** schemas in `packages/shared`, used by both sides                                                                                                                                                                                | one contract                                   |
| DB                 | **PostgreSQL + Drizzle ORM** (quizzes, history)                                                                                                                                                                                         | durable data                                   |
| Live game state    | In-memory behind a `RoomStore` interface first; Redis implementation in brownie phase                                                                                                                                                   | lets MVP ship fast, scale later                |
| Tests              | **Vitest** (unit), **Playwright** (e2e), custom **bot simulator** script                                                                                                                                                                |                                                |
| Charts (analytics) | **Recharts** styled to match design system                                                                                                                                                                                              |                                                |
| Containers         | Docker + docker-compose (web, server, postgres, redis)                                                                                                                                                                                  |                                                |

---

## 3. Repo layout

```text
quizblast/
├─ project.md                  # this file
├─ DECISIONS.md                # agent logs choices here
├─ CREDITS.md                  # every third-party asset: name, author, license, URL
├─ ASSETS.md                   # asset manifest (see §6) - user fills in downloads
├─ pnpm-workspace.yaml
├─ frontend/                   # Next.js (own Dockerfile + docker-compose.yml)
│  ├─ app/
│  │  ├─ page.tsx                      # landing + PIN entry
│  │  ├─ join/[code]/page.tsx          # pick name + avatar
│  │  ├─ play/[code]/page.tsx          # player screen (phone-first)
│  │  ├─ host/new/page.tsx             # quiz creator
│  │  ├─ host/library/page.tsx         # my quizzes
│  │  ├─ host/[code]/page.tsx          # presenter/host screen (big screen)
│  │  ├─ spectate/[code]/page.tsx
│  │  ├─ browse/page.tsx               # public rooms (brownie)
│  │  └─ history/page.tsx              # stats (brownie)
│  ├─ components/ (ui/, game/, fx/)
│  ├─ lib/ (socket.ts, clock.ts, sound.ts, store.ts)
│  └─ public/assets/ (lottie/, sfx/, music/, img/, fonts/)
├─ backend/                    # Fastify + Socket.IO (own Dockerfile + docker-compose.yml)
│  └─ src/
│     ├─ index.ts, socket.ts
│     ├─ game/ (Room.ts, stateMachine.ts, scoring.ts, timers.ts)
│     ├─ store/ (RoomStore.ts, MemoryStore.ts, RedisStore.ts)
│     ├─ http/ (quizzes.ts, health.ts)
│     └─ db/ (schema.ts, migrations/)
├─ packages/
│  └─ shared/                  # zod schemas, event names, TS types, scoring fn
└─ scripts/
   ├─ bots.ts                  # spawns N fake players for load/e2e testing
   └─ fetch-assets.sh          # optional asset downloader (see §6)
```

---

## 4. HARD RULES for the agent

1. **Do NOT generate art.** No AI-generated images, no hand-written complex SVG illustrations, no invented Lottie JSON. Allowed to author yourself: trivial geometric SVG (triangle, diamond, circle, square, stars, blobs from simple paths), CSS effects, code-driven animation. Everything else comes from the sources in §6.
2. **Assets are referenced by fixed filenames** from the manifest in §6. If a file is missing, render a graceful fallback (CSS shape / no sound) and never crash. Never block a phase waiting for assets.
3. **Server is authoritative.** Clients never decide correctness, score, timing or rank.
4. **Never send the correct answer to players** before the reveal. Strip `correct` from the question payload.
5. All socket payloads validated with Zod on the server. Reject and ignore anything malformed.
6. Respect `prefers-reduced-motion`: swap big motion for fades, no screen shake, no confetti, keep sounds optional.
7. Animate only `transform` and `opacity` (plus `clip-path` sparingly). Target 60fps on a mid-range phone.
8. Mobile-first for **player** pages (thumb-reachable, 44px+ targets). Desktop/projector-first for **host** pages (huge type, readable from 5 metres).
9. Every asset used is logged in `CREDITS.md` with license. Prefer CC0 / MIT / "free for commercial use".
10. No placeholder lorem ipsum anywhere. Use the voice in §5.5.

---

## 5. Design system - "Non-AI", flashy, chunky, playful

### 5.1 Direction: **Neo-brutalist party game**

Think sticker book meets arcade: thick black outlines, hard offset shadows (no blur), saturated flat colors, slightly rotated cards, oversized type, squash-and-stretch motion. This is deliberately the opposite of the generic "AI SaaS" look.

**Banned (these scream "AI template"):** purple→blue gradient hero, glassmorphism/frosted cards, soft blurred drop shadows, Inter/Roboto as the display font, centered "Welcome to the future of…" copy, emoji used as icons, sparkle ✨ everywhere, perfectly symmetric card grids with identical padding, rounded-2xl-on-everything.

### 5.2 Palette (CSS variables → Tailwind theme tokens)

```css
:root {
  --ink: #0f0a1e; /* outlines, text */
  --paper: #fff3dc; /* warm cream background */
  --hot-pink: #ff3d81;
  --sun: #ffd400;
  --lime: #b6f23a;
  --sky: #22d3ee;
  --violet: #7b3ff2;
  --tangerine: #ff7a1a;
  --correct: #22c55e;
  --wrong: #ff3b3b;
}
```

**Answer tiles (always color + shape so it's color-blind safe):** pink = triangle, sky = diamond, sun = circle, lime = square. Author those four shapes as inline SVG.

Use full-bleed solid color backgrounds that change per game phase (lobby = violet, question = paper, correct = green, wrong = red, leaderboard = ink, podium = sun). Color changes themselves are part of the animation.

### 5.3 Typography (all free, load with `next/font` or Fontsource)

- **Display:** `Lilita One` (Google Fonts) - or for a more editorial feel `Clash Display` / `Cabinet Grotesk` from **Fontshare** (free commercial use).
- **Body/UI:** `DM Sans` or `Space Grotesk` (Google Fonts).
- **PIN / numbers / timer:** `Space Mono` (Google Fonts) or `Rubik Mono One`.

### 5.4 Component feel

- Border: `3–4px solid var(--ink)`, radius mixed (some 12px, some 0, some pill) - not uniform.
- Shadow: `6px 6px 0 var(--ink)`; on press translate by `(4px,4px)` and shrink shadow to `2px 2px 0` (button "squish").
- Cards tilt `-2deg…+2deg`, hover/tap straightens with a spring.
- Buttons: big, bold, uppercase-ish labels, spring scale on hover/tap.
- Backgrounds: layered SVG waves/blobs/patterns (from §6 sources) with slow parallax float; subtle grain overlay (PNG noise from §6).

### 5.5 Voice / microcopy

Short, punchy, a bit cheeky. Examples: "Got a code? Punch it in." / "Waiting for the host to hit go…" / "Lightning fast! +987" / "Ouch. Next one." / "Streak on fire 🔥×3" (use the animated fire asset, not the Unicode emoji). Error: "That code's not live. Double-check it?"

### 5.6 Motion principles

- Springs, not eases (stiffness ~300–500, damping ~20–30). Overshoot is good.
- Stagger everything that appears in groups (50–90ms).
- Anticipation + overshoot on big moments (countdown, reveal, podium).
- Every state change has a sound AND a motion. Sound can be muted globally (persisted in localStorage).
- One "hero" moment per screen, the rest stays calm.

---

## 6. Asset sourcing (agent must NOT create these)

### 6.1 Workflow (important)

1. In **Phase 0**, the agent generates `ASSETS.md`: a table of every asset **slot** (filename, where it's used, suggested search keywords, preferred source link). The table below is the starting list; extend as needed.
2. **The human downloads the files** into `frontend/public/assets/...` using exactly those filenames (about 20 min of work), OR runs `scripts/fetch-assets.sh` for the ones with stable URLs.
3. The agent builds all UI against those filenames with fallbacks, so development never blocks.
4. Agent appends each used asset to `CREDITS.md` (title, author, license, URL).

> Always check each asset's license page. "Free" on LottieFiles often means free with attribution or for specific use - read the license on every download.

### 6.2 Where to get what

| Need                                                                                                 | Source                                                                                                                                                                                                                                                                           | Notes                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Lottie animations** (confetti, trophy, checkmark, cross, loading, rocket, crown, medal, countdown) | **LottieFiles** - https://lottiefiles.com/featured-free-animations · **IconScout** free Lottie - https://iconscout.com/lottie-animations                                                                                                                                         | Download as **.json** (or .lottie). Search terms in table below.                                                                                                                                                                    |
| **Interactive/state-machine animations** (optional, very flashy)                                     | **Rive Community** - https://rive.app/community                                                                                                                                                                                                                                  | Use `@rive-app/react-canvas`. Optional.                                                                                                                                                                                             |
| **Animated emoji (fire streak, trophy, party, eyes, clap)**                                          | **Noto Emoji Animation** - https://googlefonts.github.io/noto-emoji-animation/ (CC BY 4.0)                                                                                                                                                                                       | Each emoji ships as Lottie JSON / WebP / GIF. Download via the site's links, or pattern `https://fonts.gstatic.com/s/e/notoemoji/latest/<codepoint>/lottie.json` (e.g. `1f525` = 🔥). **Verify the URL works before scripting it.** |
| **Static 3D-ish emoji/stickers**                                                                     | **Microsoft Fluent Emoji** - https://github.com/microsoft/fluentui-emoji (MIT)                                                                                                                                                                                                   | 3D PNG/SVG sets for podium medals, reactions.                                                                                                                                                                                       |
| **Sound effects**                                                                                    | **Pixabay SFX** - https://pixabay.com/sound-effects/ · **Mixkit** - https://mixkit.co/free-sound-effects/ · **Kenney audio packs (CC0)** - https://kenney.nl/assets?q=audio (Interface Sounds, Digital Audio, Casino Audio) · **Freesound** - https://freesound.org (filter CC0) | Kenney is the safest license-wise (CC0).                                                                                                                                                                                            |
| **Background music (lobby/loop)**                                                                    | **Pixabay Music** - https://pixabay.com/music/ · **Incompetech (Kevin MacLeod)** - https://incompetech.com (CC BY, needs credit)                                                                                                                                                 | Search "arcade", "upbeat game show", "quiz". Loopable, ≤2MB.                                                                                                                                                                        |
| **Avatars for players**                                                                              | **DiceBear** (algorithmic, not AI) - `@dicebear/core` + `@dicebear/collection`; styles `fun-emoji`, `bottts`, `thumbs`, `adventurer`, `croodles` - https://www.dicebear.com/styles/ · alt: **Boring Avatars** (`boring-avatars` npm)                                             | Generate from the player's name as seed, locally via npm (no runtime API dependency). Check each style's license (some are CC BY).                                                                                                  |
| **Backgrounds: waves/blobs/patterns**                                                                | **Haikei** - https://haikei.app · **getwaves.io** · **Hero Patterns** - https://heropatterns.com · **SVG Backgrounds** - https://www.svgbackgrounds.com · **Blobmaker** - https://www.blobmaker.app                                                                              | Export as SVG, tint with palette from §5.2.                                                                                                                                                                                         |
| **Grain/noise overlay**                                                                              | **Transparent Textures** - https://www.transparenttextures.com                                                                                                                                                                                                                   | One tiny PNG at ~6–10% opacity.                                                                                                                                                                                                     |
| **Spot illustrations (empty states, 404, "no quizzes yet")**                                         | **unDraw** - https://undraw.co (recolor to palette, free) · **Open Peeps** - https://www.openpeeps.com (CC0) · **Storyset** - https://storyset.com (attribution)                                                                                                                 | Use sparingly; neo-brutalist look prefers shapes + big type.                                                                                                                                                                        |
| **Icons**                                                                                            | **Lucide** (`lucide-react`) or **Phosphor** (`@phosphor-icons/react`)                                                                                                                                                                                                            | Thicken stroke to 2.5–3 to match the chunky style.                                                                                                                                                                                  |
| **Animated UI components to copy from**                                                              | **React Bits** - https://reactbits.dev (https://github.com/DavidHDev/react-bits) · **Magic UI** - https://magicui.design · **Aceternity UI** - https://ui.aceternity.com · **Animata** - https://animata.design · **21st.dev** - https://21st.dev                                | Copy-paste, then **restyle to §5** (they default to a generic dark/glassy look - override colors, borders, shadows). Good for: text effects (scramble, shuffle, split), marquee, number tickers, confetti buttons.                  |
| **Number counting animation**                                                                        | `@number-flow/react` (NumberFlow) or `react-countup`                                                                                                                                                                                                                             | For points and leaderboard scores.                                                                                                                                                                                                  |
| **Fonts**                                                                                            | Google Fonts · Fontshare - https://www.fontshare.com · Fontsource (npm)                                                                                                                                                                                                          | See §5.3.                                                                                                                                                                                                                           |
| **Color help**                                                                                       | Coolors - https://coolors.co · Realtime Colors - https://www.realtimecolors.com                                                                                                                                                                                                  | Only if tweaking palette.                                                                                                                                                                                                           |

### 6.3 Asset manifest (starting list - put into ASSETS.md)

| Slot (filename in `public/assets/…`)                  | Used in                       | Search keywords / source                                  |
| ----------------------------------------------------- | ----------------------------- | --------------------------------------------------------- |
| `lottie/confetti-burst.json`                          | correct answer, podium        | LottieFiles: "confetti burst"                             |
| `lottie/confetti-cannon.json`                         | podium finale                 | LottieFiles: "confetti cannon", "celebration"             |
| `lottie/check-correct.json`                           | player correct screen         | LottieFiles: "success checkmark"                          |
| `lottie/cross-wrong.json`                             | player wrong screen           | LottieFiles: "error cross", "wrong"                       |
| `lottie/trophy.json`                                  | podium / winner               | LottieFiles: "trophy gold"                                |
| `lottie/crown.json`                                   | #1 on leaderboard             | LottieFiles: "crown"                                      |
| `lottie/fire-streak.json`                             | streak indicator              | Noto animated 🔥 (`1f525`)                                |
| `lottie/loading-dots.json`                            | waiting / connecting          | LottieFiles: "loading dots playful"                       |
| `lottie/waiting-lobby.json`                           | lobby idle                    | LottieFiles: "waiting", "hourglass", "characters waiting" |
| `lottie/rocket.json`                                  | game start                    | LottieFiles: "rocket launch"                              |
| `lottie/clock-tick.json`                              | timer decoration              | LottieFiles: "alarm clock", "stopwatch"                   |
| `lottie/medal-1.json`, `medal-2.json`, `medal-3.json` | podium                        | LottieFiles: "gold/silver/bronze medal"                   |
| `sfx/join-pop.mp3`                                    | player joins lobby            | Kenney Interface Sounds / Pixabay "pop"                   |
| `sfx/whoosh.mp3`                                      | question/answers enter        | Pixabay "whoosh"                                          |
| `sfx/countdown-tick.mp3`                              | 3-2-1                         | Kenney Digital Audio "tick/beep"                          |
| `sfx/countdown-go.mp3`                                | "GO!"                         | Pixabay "game start"                                      |
| `sfx/timer-loop.mp3`                                  | last 5 seconds                | Pixabay "clock ticking"                                   |
| `sfx/answer-lock.mp3`                                 | answer submitted              | Kenney "click/confirm"                                    |
| `sfx/correct.mp3`                                     | correct                       | Pixabay "correct ding" / Mixkit "winning"                 |
| `sfx/wrong.mp3`                                       | wrong                         | Pixabay "wrong buzzer"                                    |
| `sfx/reveal-drumroll.mp3`                             | before leaderboard/podium     | Pixabay "drum roll"                                       |
| `sfx/rank-swap.mp3`                                   | leaderboard reorder           | Kenney "slide / swish"                                    |
| `sfx/fanfare.mp3`                                     | podium                        | Pixabay "victory fanfare"                                 |
| `music/lobby-loop.mp3`                                | lobby                         | Pixabay Music "upbeat game show"                          |
| `music/question-loop.mp3`                             | during questions (low volume) | Pixabay Music "quiz thinking"                             |
| `img/grain.png`                                       | global overlay                | Transparent Textures                                      |
| `img/bg-waves.svg`, `bg-blobs.svg`, `bg-pattern.svg`  | backgrounds                   | Haikei / Hero Patterns                                    |
| `img/empty-quizzes.svg`, `img/404.svg`                | empty states                  | unDraw / Open Peeps                                       |

---

## 7. Game architecture

### 7.1 Room state machine (server-side, per room)

```text
LOBBY → COUNTDOWN(3s) → QUESTION_ACTIVE → QUESTION_RESULT → LEADERBOARD ─┐
            ▲                                                              │
            └───────────────── (more questions) ───────────────────────────┘
                                   (no more) → PODIUM → ENDED
Any state ⇄ PAUSED (host only, brownie)
```

Host drives transitions with `host:next`. Optionally auto-advance (setting). Server timers fire `QUESTION_ACTIVE → QUESTION_RESULT` when time is up **or** when all connected players have answered.

### 7.2 Socket events (all payloads in `packages/shared`, Zod-validated)

**Client → Server**

- `room:create {quizId, settings}` → host gets `{code, hostToken}`
- `room:join {code, name, avatarSeed, role: 'player'|'spectator', password?}` → `{playerId, reconnectToken}`
- `room:rejoin {code, playerId, reconnectToken}` (or `hostToken` for host)
- `host:start`, `host:next`, `host:skip`, `host:pause`, `host:resume`, `host:end`, `host:kick {playerId}`, `host:lock {locked}`
- `answer:submit {questionIndex, choice: number[]}`
- `time:ping {t0}`

**Server → Client**

- `room:state` (full snapshot, sent on join/rejoin)
- `lobby:update {players[]}`
- `game:countdown {startsAt}`
- `question:show {index, total, text, type, options[], imageUrl?, startsAt, endsAt}` ← **no correct answer**
- `answer:ack {accepted: boolean, reason?}` (to the submitting player only)
- `question:progress {answeredCount, totalPlayers, answeredIds[]}` (drives "who answered" UI; send IDs only to host/spectators)
- `question:result {correct[], distribution[], perPlayer: {playerId, correct, pointsGained, streak}}` (player gets own row only; host gets all)
- `leaderboard:update {top[], you?: {rank, score}}`
- `game:paused / game:resumed {endsAt}` · `game:ended {podium[], stats}`
- `player:kicked`, `error {code, message}`
- `time:pong {t0, serverNow}`

### 7.3 Clock sync (countdown identical on every device)

- Server stamps `startsAt` and `endsAt` as epoch ms in **server time**.
- Client runs 5 quick `time:ping`s on connect (and every ~30s), computes `offset = serverNow + rtt/2 − Date.now()` using the sample with the lowest RTT.
- Countdown UI = `endsAt − (Date.now() + offset)`, driven by `requestAnimationFrame`, not `setInterval`.
- Timer bar is a CSS/Motion transform animation (scaleX) seeded from the remaining time, so it's smooth.

### 7.4 Scoring (server-side only)

```ts
// responseMs = serverReceivedAt - startsAt  (NEVER trust a client timestamp)
// Accept if responseMs <= timeLimitMs + 300ms grace; else reject.
base = correct ? Math.round(1000 * (1 - responseMs / timeLimitMs / 2)) : 0; // 500..1000
streakBonus = correct ? Math.min(streak, 5) * 100 : 0;
points = base + streakBonus;
// multiple-select: score = base * (correctPicked - wrongPicked) / totalCorrect, floored at 0
```

Put this pure function in `packages/shared/scoring.ts` and unit-test it heavily.

### 7.5 Duplicate-submission prevention

`answers: Map<questionIndex, Map<playerId, Answer>>` per room. First valid submission wins; later ones get `answer:ack {accepted:false, reason:'duplicate'}`. UI also locks instantly after tap (optimistic), but the server is the real gate.

### 7.6 Disconnection / reconnection

- On join, server issues `playerId` + `reconnectToken`; client stores them in `localStorage` keyed by room code.
- Socket drop → mark player `connected:false`, keep their score and answers, show a greyed avatar in the lobby/host view. **Do not remove them** and do not block the game.
- On reconnect → `room:rejoin` → server swaps the new socket id in, replies with a full `room:state` (current phase, current question with remaining time, own score, whether already answered).
- Host drop → game auto-pauses after 10s of host absence (timers shifted on resume); host rejoins using `hostToken`. If host is gone > 5 min, end the room.
- Empty rooms and ended rooms are garbage-collected (TTL).

### 7.7 Room codes

6-digit numeric string via `crypto.randomInt`, retry on collision with any live room. Displayed as `445 927` in huge Space Mono.

### 7.8 Data model (Postgres, Drizzle)

- `quizzes(id, owner_key, title, created_at)`
- `questions(id, quiz_id, position, type, text, image_url, time_limit_s, options jsonb, correct jsonb)`
- `games(id, quiz_id, code, started_at, ended_at)` _(history, brownie)_
- `game_players(id, game_id, name, final_score, final_rank)`
- `game_answers(game_id, player_id, question_idx, choice jsonb, correct, response_ms, points)`

Host identity uses a random `ownerKey` stored in localStorage for guests. Signed-in accounts use username + password sessions (`users` and `sessions` tables) via `/auth/login`; signed-in quiz and history requests are scoped to the account, and guest data is claimed on sign-in.

### 7.9 Horizontal scaling (brownie)

`@socket.io/redis-adapter` for cross-instance broadcast; live room state in Redis (`room:{code}` JSON with TTL); one instance "owns" each room's timers via a Redis lock with heartbeat (`SET room:{code}:owner <instanceId> NX PX 5000`); load balancer uses sticky sessions. Implement behind the existing `RoomStore` interface so game logic doesn't change.

---

## 8. Screen-by-screen animation spec (this is the "wow" list)

Implement with Motion for layout/springs, GSAP timelines for sequences, Lottie for pre-made animations, Howler for sound.

| Screen                       | Required animation moments                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Landing**                  | Giant PIN input; each digit "pops" in with a squash spring + tick sound; floating answer-shapes (triangle/diamond/circle/square) drift with parallax; headline words stagger in with slight rotation; "Join" button squish; wrong code → input shakes (x-axis keyframes) + red flash.                                                                           |
| **Join / avatar pick**       | Avatar grid (DiceBear) pops in with stagger; selected one scales and wiggles; re-roll button spins the avatar.                                                                                                                                                                                                                                                   |
| **Lobby (host screen)**      | Room code huge + pulsing; each player joining **pops in** from a random angle with `join-pop` sfx; names float gently; live player counter ticks (NumberFlow); lobby music loop; "Start" button breathes.                                                                                                                                                        |
| **Lobby (player)**           | "You're in!" with own avatar bouncing; Lottie waiting animation; fun rotating tips.                                                                                                                                                                                                                                                                              |
| **Countdown**                | Background color flips per number; 3-2-1-GO scale from 3x → 1x with rotation overshoot (GSAP timeline); tick sfx each second, "go" sfx at 0; rocket Lottie optional.                                                                                                                                                                                             |
| **Question (host)**          | Question text drops in (word-by-word stagger); image (if any) flips in; four answer tiles slide in from alternating sides with stagger + `whoosh`; **timer bar** shrinks and shifts sun → tangerine → red; last 5s: bar shakes, numerals pulse, `timer-loop` sfx; avatars of players who answered **fill a row of "locked-in" slots** with a pop as they submit. |
| **Question (player)**        | Four giant colored shape-buttons filling the screen; tap → chosen one scales up, others fade/shrink, `answer-lock` sfx, haptic (`navigator.vibrate(30)`); "Locked in! Waiting…" with loading Lottie.                                                                                                                                                             |
| **Result (host)**            | Wrong tiles shrink/fade, correct tile pulses with a glow ring; answer distribution bars grow with spring (height transform); drumroll → reveal.                                                                                                                                                                                                                  |
| **Result (player)**          | Full-screen color wash: green (correct) / red (wrong); `check-correct` / `cross-wrong` Lottie; `+points` counts up with NumberFlow; streak fire Lottie scales in with multiplier badge; correct → `confetti-burst`.                                                                                                                                              |
| **Leaderboard**              | Rows **reorder with layout animation** (Motion `layout` + `layoutId`) so players visibly overtake; rank change arrows ▲▼ flash; scores count up; `rank-swap` sfx on move; #1 gets crown Lottie; "you" row highlighted on player devices with rank change callout ("Up 3 spots!").                                                                                |
| **Podium**                   | Drumroll; 3rd → 2nd → 1st columns **rise** in sequence (GSAP timeline) with avatars dropping on top; medal Lottie; `confetti-cannon` from both sides + canvas-confetti bursts; `fanfare` sfx; winner name scales with a text-shine effect. Rest of players scroll in below.                                                                                      |
| **Host dashboard (creator)** | Question cards reorder via drag (dnd-kit) with lift/tilt; add-question button spawns a new card with pop; timer slider with live preview; live "preview as player" mock.                                                                                                                                                                                         |
| **Global**                   | Page transitions = color wipe/slide between routes; custom cursor on host screens (optional); buttons always squish; a global mute toggle (sticky, bottom corner, animated speaker icon).                                                                                                                                                                        |

---

## 9. BUILD PHASES

> After each phase: tests/lint pass → commit → print summary. Each phase lists a ready-to-paste **Prompt** that describes the intent (the agent already has this whole file as context).

### Phase 0 - Scaffolding and asset manifest

**Tasks**

- Init pnpm monorepo: `frontend` (Next.js + TS + Tailwind v4), `backend` (Fastify + Socket.IO + TS, `tsx` for dev), `packages/shared`.
- ESLint, Prettier, `tsconfig` paths, shared package consumed by both apps.
- Create `DECISIONS.md`, `CREDITS.md`, **`ASSETS.md`** (from §6.3, with a "downloaded?" checkbox column).
- Create empty `frontend/public/assets/{lottie,sfx,music,img,fonts}` folders with `.gitkeep`.
- Write `scripts/fetch-assets.sh` that downloads only assets with stable, verified URLs (Noto animated emoji); leave the rest as TODO comments with source links.
- `pnpm dev` runs web + server together (`concurrently` or turbo).

**Done when:** both apps boot, a `GET /health` on the server returns ok, web shows a blank styled page, `ASSETS.md` exists.
**Prompt:** "Execute Phase 0 of project.md. Do not generate any art. Produce ASSETS.md exactly from §6.3."

### Phase 1 - Design system and base components

**Tasks**

- Tailwind theme tokens from §5.2; fonts via `next/font`; global grain overlay; reduced-motion hook.
- Build primitives: `Button` (squish), `Card` (tilted, hard shadow), `Input`, `PinInput`, `Badge`, `Avatar` (DiceBear), `AnswerTile` (with shape SVGs), `TimerBar`, `Scoreboard row`, `SoundToggle`.
- `lib/sound.ts`: Howler wrapper with `play(name)`, `loop(name)`, `mute()`, lazy-load, unlock-on-first-gesture, graceful no-op if file missing.
- `lib/fx.ts`: confetti helpers; `LottieSlot` component that renders a Lottie from `/assets/lottie/<name>.json` or a fallback if missing.
- A `/_design` route (dev only) showing every component and animation for visual QA.

**Done when:** `/_design` shows all components, they animate on hover/tap, nothing relies on a missing asset to render.
**Prompt:** "Execute Phase 1. Implement the design system in §5 as a neo-brutalist party-game look. Reuse patterns from React Bits / Magic UI only as a starting point and restyle them to match the tokens."

### Phase 2 - Shared contracts and pure game logic

**Tasks**

- In `packages/shared`: Zod schemas for every event in §7.2, enums for phases, `scoring.ts` (§7.4), room code util.
- In `backend/game`: `Room` class + state machine (§7.1) as **pure, socket-free logic** with injected clock/timers so it is testable.
- `RoomStore` interface + `MemoryStore`.
- Unit tests (Vitest): scoring edge cases (0ms, at limit, grace, wrong, streak cap, multi-select), duplicate answers, phase transitions, kicking, early-finish when all answered.

**Done when:** `pnpm test` passes with good coverage of scoring + state machine; no sockets needed.
**Prompt:** "Execute Phase 2. Keep all game rules in pure TypeScript with injected time so they're unit-testable."

### Phase 3 - Realtime server (Socket.IO) + HTTP API

**Tasks**

- Wire Socket.IO to `Room`: create/join/rejoin, host actions, answer submit, ping/pong clock sync.
- Socket auth: host via `hostToken`, players via `reconnectToken`. Rate-limit events per socket.
- Fastify REST: `POST/GET/PUT/DELETE /quizzes` (+ questions), validated with Zod, using Postgres + Drizzle (docker postgres for dev).
- Disconnect/reconnect logic from §7.6; room GC.
- `scripts/bots.ts`: spawns N bots that join a code and answer randomly with random delays.

**Done when:** running `bots.ts` with 50 bots against a room plays a full game headlessly; reconnect test (kill a bot's socket mid-question, rejoin) restores state; duplicate answers rejected.
**Prompt:** "Execute Phase 3. The server is authoritative for time, correctness and score. Never emit the correct answer before the reveal."

### Phase 4 - Host: quiz creator and library

**Tasks**

- `/host/new`: title, add/remove/reorder MCQ questions (dnd-kit), 2–4 options, mark correct, time limit (5–120s), live preview.
- `/host/library`: list/edit/delete/duplicate quizzes, "Host this" button → creates room → routes to `/host/[code]`.
- Empty state with spot illustration (from §6 `empty-quizzes.svg`, fallback to type-only).
- Form validation with Zod; autosave draft.

**Done when:** a host can build a 5-question quiz and launch a room from the UI.
**Prompt:** "Execute Phase 4 with the chunky design system. Make the creator feel like a game, not a form."

### Phase 5 - Join flow and lobby

**Tasks**

- Landing PIN entry → validate code via socket/HTTP → `/join/[code]` (name + avatar pick) → lobby.
- Host lobby screen: giant code, QR code of the join URL (`qrcode.react`), live player pops, start button, settings (auto-advance, show leaderboard each round).
- Socket client lib: connect, reconnect with stored tokens, `useServerClock`, Zustand store synced from `room:state` + events.
- Duplicate-name handling ("Sam" → "Sam 2"), profanity-safe name length/charset limits.

**Done when:** multiple browser tabs/phones can join one room and appear live in the host lobby with animations and sound; refreshing a player tab rejoins seamlessly.
**Prompt:** "Execute Phase 5. Implement the lobby animations from §8 exactly. Use only assets from the manifest."

### Phase 6 - The game loop UI (core experience)

**Tasks**

- Host screens: countdown, question, result, leaderboard, podium.
- Player screens: countdown, answer buttons, locked-in, feedback (correct/wrong + points + streak), rank update, final result.
- Synced countdown with `useServerClock` + rAF; timer bar; last-5s effects.
- "Who answered" live row on host screen (`question:progress`).
- All animation/sound moments from §8, including leaderboard layout reordering and podium GSAP timeline.
- Reduced-motion variants.

**Done when:** a full game with 5+ bots and 2 real devices plays start to podium; countdown differs by < ~100ms across devices; all §8 moments exist (with graceful fallback for missing assets).
**Prompt:** "Execute Phase 6. This is the heart of the product - every transition needs a spring, a stagger, and a sound. Follow §8 line by line."

### Phase 7 - Robustness and MVP hardening

**Tasks**

- Network chaos tests: toggle offline/online mid-question, background the mobile tab, refresh host.
- Server: input validation fuzz, rate limit tests, memory leak check on room GC.
- Handle: room not found, room locked/ended, name taken, host left, late join mid-game (join as "late player", starts at 0).
- Accessibility: focus states, aria-live for countdown/result, color-blind shapes verified, font scaling.
- Playwright e2e: host + 2 players full game.

**Done when:** MVP checklist in §1 is fully ticked and e2e passes. **Tag this commit `mvp`.**
**Prompt:** "Execute Phase 7. Try to break the game: reconnects, duplicates, late joins, double host tabs. Fix everything you find."

### Phase 8 - Brownie: host controls + answered indicators polish

- Pause/resume (shift `endsAt`, freeze timer bar), skip question, kick player, lock room, end game early.
- Host control bar UI with confirm animations; kicked player sees a friendly "You got yeeted" screen.
- Polish "who answered" avatars (pop into slots; typewriter of count).

### Phase 9 - Brownie: more question formats

- True/False (two giant tiles), multiple-select (toggle tiles + "Lock it in" button), image-based (upload to local `/uploads` or S3-compatible; show image with flip-in).
- Update schemas, scoring (multi-select), creator UI, and player/host UIs.

### Phase 10 - Brownie: spectator mode and private/public rooms

- Spectator role: sees question, live answer distribution, leaderboard; cannot answer; shown in a separate counter.
- Room settings: public (listed on `/browse`) vs private (code only), optional password (hash with argon2/bcrypt, never store plain).
- `/browse` page with animated room cards (live player counts).

### Phase 11 - Brownie: history and analytics

- Persist finished games/answers to Postgres.
- `/history`: past games, your placement, accuracy, avg response time, hardest questions, per-player stats; Recharts charts styled in the neo-brutalist theme (thick strokes, flat fills).

### Phase 12 - Brownie: Redis + Docker

- `RedisStore` implementing `RoomStore`; Redis adapter for Socket.IO; room-owner lock (§7.9).
- Dockerfiles for `web` and `server` (multi-stage, non-root), `docker-compose.yml` with `web`, `server` (2 replicas behind a sticky proxy such as Caddy/nginx), `postgres`, `redis`, healthchecks, `.env.example`.
- `README.md` with: `docker compose up --build` → open http://localhost:3000.
- Verify: two server replicas, players on different instances, game still consistent.

---

## 10. Testing checklist

- `pnpm test` - unit (scoring, state machine, validators).
- `pnpm e2e` - Playwright: host + 2 players, full game, reconnect.
- `pnpm bots -- --code 123456 --count 100` - load test; server CPU/memory sane, no event loss.
- Manual: two real phones + one laptop on the same Wi-Fi; one phone goes into airplane mode mid-question, comes back.
- Lighthouse on landing + player page (mobile): Performance ≥ 85, no layout shift on animations.

---

## 11. Definition of done

- [ ] Every MVP checkbox in §1 passes.
- [ ] No AI-generated art; every asset listed in `CREDITS.md` with a license.
- [ ] No banned "AI template" patterns from §5.1.
- [ ] Every screen in §8 has its animation + sound (or graceful fallback).
- [ ] Works on mobile Safari + Chrome for players, desktop Chrome/Firefox for host.
- [ ] `docker compose up --build` works from a clean clone (brownie phase 12).
- [ ] `README.md` has setup, env vars, architecture diagram, and the event protocol table.

---

## 12. Kickoff prompt (paste this first into the agent)

```text
You are building QuizMeUp, a real-time multiplayer quiz platform. The complete
spec is in project.md at the repo root. Read the entire file first.

Rules: do NOT generate any art, animation files, or sound files yourself. Use only
the asset slots and sources listed in section 6 and reference them by the exact
filenames in ASSETS.md, with graceful fallbacks if a file is missing. The visual
style is neo-brutalist party game (section 5) - avoid every pattern in section 5.1's
banned list.

Start with Phase 0. After finishing each phase, run its "Done when" checks, commit,
print a 5-line summary, and continue to the next phase. Log any decision you make in
DECISIONS.md. Do not start brownie phases (8+) until the MVP checklist in section 1
is fully passing and tagged `mvp`.
```
