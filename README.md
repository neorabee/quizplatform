# QuizMeUp - Real-Time Multiplayer Quiz Platform

A Kahoot/Mentimeter-style live party quiz: a host builds quizzes and opens a **6-digit room code**, players and spectators join from their own devices, every device sees the same question with a server-synced countdown, answers are scored on the server by correctness + speed, and the leaderboard reshuffles live until the podium.

> Complete specification, phase plan and hard rules live in [`project.md`](./project.md). Technical decisions are logged in [`DECISIONS.md`](./DECISIONS.md), asset slots in [`ASSETS.md`](./ASSETS.md), and licenses in [`CREDITS.md`](./CREDITS.md). Public deployment instructions for Vercel + a backend container host are in [`DEPLOYMENT.md`](./DEPLOYMENT.md).

---

## Quick Start (Docker Compose)

Requirements:

- Docker Engine with Compose v2
- Commands run from the repository root

The repository contains two independent Compose environments:

- `frontend/` - Next.js standalone web app (`frontend/Dockerfile`, `frontend/docker-compose.yml`)
- `backend/` - Fastify + Socket.IO API, Postgres, Redis and nginx (`backend/Dockerfile`, `backend/docker-compose.yml`)

### 1. Create the environment file

```bash
cp .env.example .env
```

The defaults work for localhost. Change ports or credentials in `.env` if the defaults are unavailable.

### 2. Start the backend

```bash
docker compose -f backend/docker-compose.yml --env-file .env up --build -d
```

This starts the API on host port `4000`, with Postgres and Redis on the internal Compose network.

### 3. Start the frontend

```bash
docker compose -f frontend/docker-compose.yml --env-file .env up --build -d
```

This builds and serves the web UI on host port `3000`.

### 4. Verify

Open **http://localhost:3000** and check the API health endpoint:

```bash
curl http://localhost:4000/health
```

Expected response: `{"status":"ok","service":"QuizMeUp",...}`.

### 5. Stop the stack

```bash
docker compose -f frontend/docker-compose.yml --env-file .env down
docker compose -f backend/docker-compose.yml --env-file .env down -v
```

`-v` removes the Postgres, Redis and uploads volumes.

> **Joining from a phone on the same Wi-Fi?** Just open the lobby. When the host page is opened at `http://localhost:3000`, the web app asks `/api/lan-origins` for the machine's LAN IP (e.g. `192.168.1.73`) and builds the QR code and join link from that address automatically. Phone browsers then talk to `<lan-ip>:4000`, with LAN origins allowed by the server. The Docker `web` service uses `network_mode: host` so it can read the host's real Wi-Fi/Ethernet interface; if you run behind a tunnel/custom domain, set `NEXT_PUBLIC_PUBLIC_URL`, `NEXT_PUBLIC_SERVER_URL`, and `CORS_ORIGIN`, then rebuild the frontend with `docker compose -f frontend/docker-compose.yml --env-file .env up --build -d`.

What comes up:

| Service                | Compose file                  | Port (host)     | Description                                                     |
| ---------------------- | ----------------------------- | --------------- | --------------------------------------------------------------- |
| `web`                  | `frontend/docker-compose.yml` | `3000`          | Next.js standalone production build (UI)                        |
| `proxy`                | `backend/docker-compose.yml`  | `4000`          | Nginx reverse proxy in front of the `server` instance           |
| `server`               | `backend/docker-compose.yml`  | internal `4000` | Fastify + Socket.IO API (single authoritative instance)         |
| `postgres`             | `backend/docker-compose.yml`  | internal `5432` | PostgreSQL 16 - quizzes, questions, game history                |
| `redis`                | `backend/docker-compose.yml`  | internal `6379` | Room snapshots with TTL + owner lock keys                       |

The browser talks to the game server at `NEXT_PUBLIC_SERVER_URL` (default `http://localhost:4000`; loopback hosts are auto-rewritten to the page hostname when opened from a LAN IP).

> **Notes:** `uploads` is a named volume so uploaded question images persist across backend restarts. Run a single backend instance: live rooms, timers, and Socket.IO connections are authoritative in that process. Redis persists live room snapshots (`quizblast:room:<code>` with a 24h TTL) for restart recovery and stores room-owner lock keys.

---

## Local Development (without Docker)

Requirements:

- Node.js ≥ 20.9 (Node 22 LTS recommended)
- pnpm (`corepack enable`)
- Commands run from the repository root

Choose one of the two setups below. Both serve the web app on port `3000` and the API on port `4000`.

### Setup A - In-memory (no Postgres or Redis)

Use this setup to try the app with no external services. All data - quizzes, accounts/sessions, game history and rooms - is kept in memory and resets when the API restarts.

1. Do not create a repo-root `.env` file. The backend loads a root `.env` when present; with no `.env` (and no `DATABASE_URL` / `REDIS_URL` exported), it uses in-memory stores.
2. Install dependencies:

   ```bash
   pnpm install
   ```

3. Start the frontend and backend together:

   ```bash
   pnpm dev
   ```

   `pnpm dev` runs both workspaces via `concurrently`.

4. Verify:
   - Web: http://localhost:3000
   - API: http://localhost:4000/health → `{ "status": "ok", ... }`

Username and password login works out of the box at http://localhost:3000/login, and guest mode requires no account.

### Setup B - Local Postgres and Redis

1. Start Postgres and Redis on localhost ports `5432` and `6379`:

   ```bash
   docker run --name quizblast-postgres \
     -e POSTGRES_USER=quizblast -e POSTGRES_PASSWORD=quizblast -e POSTGRES_DB=quizblast \
     -p 127.0.0.1:5432:5432 -d postgres:16-alpine

   docker run --name quizblast-redis \
     -p 127.0.0.1:6379:6379 -d redis:7-alpine
   ```

   The Postgres and Redis services in `backend/docker-compose.yml` do not publish ports to the host, so use these `docker run` commands (or any local instances listening on those ports).

2. Create the environment file:

   ```bash
   cp .env.example .env
   ```

   Its default `DATABASE_URL` and `REDIS_URL` point to the local containers above.

3. Install dependencies:

   ```bash
   pnpm install
   ```

4. Start the frontend and backend together:

   ```bash
   pnpm dev
   ```

   At boot, the server runs `CREATE TABLE IF NOT EXISTS` migrations, including the `users` and `sessions` tables used by account login.

5. Open http://localhost:3000 and check http://localhost:4000/health.

Stop and remove the local data containers with:

```bash
docker rm -f quizblast-postgres quizblast-redis
```

### Environment overrides for local development

The backend reads the repo-root `.env`. The Next.js dev server does not; it reads `frontend/.env.local` (or exported shell variables). Defaults work for localhost. To override `NEXT_PUBLIC_SERVER_URL` or `NEXT_PUBLIC_PUBLIC_URL` during `pnpm dev`, create `frontend/.env.local`:

```env
NEXT_PUBLIC_SERVER_URL=http://localhost:4000
NEXT_PUBLIC_PUBLIC_URL=
```

---

## Environment Variables

The backend auto-loads the repo-root `.env` when present. The Next.js dev server reads `NEXT_PUBLIC_*` values from `frontend/.env.local` (or the process environment). Docker Compose passes values from the repo-root `.env` via `--env-file .env` as build args.

| Variable                                              | Used by          | Default                                    | Description                                                                                                         |
| ----------------------------------------------------- | ---------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                        | server           | _unset_                                    | PostgreSQL connection string. When unset, in-memory quiz/auth/history stores are used.                              |
| `REDIS_URL`                                           | server           | _unset_                                    | Redis connection string. Enables `RedisStore`, Socket.IO Redis adapter, and room-owner locks.                       |
| `PORT`                                                | server           | `4000`                                     | HTTP + Socket.IO port.                                                                                              |
| `HOST`                                                | server           | `0.0.0.0`                                  | Bind host.                                                                                                          |
| `CORS_ORIGIN`                                         | server           | `http://localhost:3000`                    | Comma-separated extra allowed browser origins. Loopback and private LAN origins are always allowed for phone joins. |
| `TRUST_PROXY`                                         | server           | _unset_                                    | Set to `1` when running behind a trusted reverse proxy so rate limits key on `X-Forwarded-For` instead of the proxy IP. |
| `UPLOADS_DIR`                                         | server           | `backend/uploads` (Docker: `/app/uploads`) | Where uploaded question images are stored and served from `/uploads/<file>`. Relative paths resolve from the process cwd. |
| `INSTANCE_ID`                                         | server           | auto-generated from PID                    | Identity used in Redis room-owner lock keys.                                                                        |
| `NEXT_PUBLIC_SERVER_URL`                              | web (build-time) | `http://localhost:4000`                    | Game server origin for browser fetches and Socket.IO. Loopback hosts auto-swap to the page hostname on LAN access.  |
| `NEXT_PUBLIC_PUBLIC_URL`                              | web (build-time) | _unset_                                    | Optional fixed public web origin printed in host-lobby QR/link (useful behind a tunnel/domain).                     |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | compose          | `quizblast`                                | Postgres container credentials used by `backend/docker-compose.yml`.                                                |

### Phone can't join

- **QR code / join link:** when the host screen is opened on `localhost`, the web app automatically detects the machine's private LAN IPv4 address via `/api/lan-origins` and uses it in the QR code and join link (`http://<lan-ip>:3000/join/<code>`). No `localhost` warning is needed.
- **Phone network:** make sure the phone is on the same Wi-Fi/network and your firewall allows TCP ports `3000` and `4000`. The web app automatically points API/Socket.IO calls at `http://<lan-ip>:4000`, and the server allows localhost/private LAN origins.
- **Docker:** the `web` container uses `network_mode: host` so it can see the host's Wi-Fi/Ethernet and Docker bridge interfaces (bridges are filtered out). Host networking is native on Linux; on macOS/Windows Docker Desktop it requires host-networking support/enablement. Rebuild after pulling changes with `docker compose -f frontend/docker-compose.yml --env-file .env up --build -d` (and `docker compose -f backend/docker-compose.yml --env-file .env up --build -d` for backend changes).
- **Multiple NICs / VPNs:** if detection picks the wrong adapter, set `NEXT_PUBLIC_PUBLIC_URL=http://<lan-ip>:3000` (and `CORS_ORIGIN` with your origin) before building.
- **Tunnels/custom domains:** set `CORS_ORIGIN=https://quiz.example.com`, `NEXT_PUBLIC_SERVER_URL=https://api.quiz.example`, and `NEXT_PUBLIC_PUBLIC_URL=https://quiz.example.com` before building.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    H[Host screen]
    P[Players phone]
    S[Spectators]
    B[Browse / History]
  end

  subgraph Web["Next.js web (port 3000)"]
    UI[App Router UI + Zustand store + useServerClock]
  end

  subgraph Edge["Nginx reverse proxy (port 4000)"]
    N[HTTP + WebSocket proxy]
  end

  subgraph Server["Fastify + Socket.IO server (single instance)"]
    A1[API + realtime server]
    R[Room state machine<br/>pure TS + injected timers]
  end

  PG[("PostgreSQL<br/>quizzes · games · game_players · game_answers")]
  RD[("Redis<br/>room:{code} JSON TTL · owner lock")]
  FS[("Uploads volume<br/>/uploads")]

  H & P & S & B --> UI
  UI -->|REST /quizzes /rooms /history /uploads| N
  UI <-->|Socket.IO| N
  N --> A1
  A1 --> R
  A1 <--> RD
  A1 <--> PG
  A1 <--> FS
```

Key mechanics:

- **Authoritative server:** all timing (`startsAt` / `endsAt` epoch ms), correctness, points, streaks and ranks are decided on the server. Public question payloads strip `correct` until the reveal.
- **Clock sync:** clients send 5 `time:ping`s on connect (and every 30s), pick the lowest-RTT sample, compute `offset = serverNow + rtt/2 − receiveTime`, and drive countdowns/timer bars with `requestAnimationFrame`.
- **Room state machine:** `LOBBY → COUNTDOWN(3s) → QUESTION_ACTIVE → QUESTION_RESULT → LEADERBOARD → (next question | PODIUM) → ENDED`, with PAUSED overlaid on countdown/question. Early finish fires when every connected player has answered.
- **Duplicate prevention:** `answers: Map<questionIndex, Map<playerId, Answer>>`; first valid submission wins, later ones get `answer:ack { accepted:false, reason:"duplicate" }`.
- **Scoring:** `base = round(1000 * (1 - (responseMs / timeLimitMs) / 2))` for a correct single-choice answer (1000 at 0ms → 500 at the limit), plus `min(streak, 5) * 100` bonus; wrong = 0 and streak resets. Multiple-select scores `base * (correctPicked - wrongPicked) / totalCorrect`, floored at 0, with streak bonus only on an exact match. Answers within `timeLimitMs + 300ms` grace are accepted.
- **Reconnection:** player/host credentials (`reconnectToken` / `hostToken`) live in `localStorage`; Socket.IO auto-reconnects and re-emits `room:rejoin` for a full `room:state` snapshot. Host absence auto-pauses after 10s and ends the room after 5 min.
- **Accounts:** `/login` signs a user in with a username and password (passwords are stored bcrypt-hashed; new usernames create an account) and stores a bearer session token in `localStorage`. Signed-in requests to `/quizzes` and `/history` are scoped to that account; guests continue to use a browser-generated `ownerKey`, which is claimed by the account on sign-in. Users/sessions live in Postgres when `DATABASE_URL` is set, otherwise in memory.
- **Public quiz catalog:** quizzes carry a quiz type, genre and public flag. Public quizzes appear on `/browse` with type/genre filters, can be hosted directly or copied into a crate for editing, and can be published from the Quiz Builder, toggled from the Quiz Crate, or uploaded as a JSON file from `/browse`. Public quizzes track total preview views and deduplicated likes from signed-in accounts or guest devices, shown on catalog cards and in the preview modal.
- **History:** when a game ends, the room's full player × question answer matrix is persisted once; `/history` computes per-player accuracy/avg response and hardest-question rankings.

---

## Screen Routes

| Route              | Purpose                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`                | Landing with giant 6-digit PIN pad, shake-on-error, links to Browse / History / Hosting                                                          |
| `/login`           | Username and password sign-in / account switch; claims guest quizzes and history on this browser                                                 |
| `/join/[code]`     | Pick nickname + DiceBear avatar, choose Playing or Spectating, enter room password if locked                                                     |
| `/play/[code]`     | Phone-first player screen: lobby, countdown, answer tiles (MCQ / True-False / multi-select / image), locked-in, result wash, leaderboard, podium |
| `/spectate/[code]` | Read-only spectator screen: live question, live answer distribution bars, result, leaderboard, podium                                            |
| `/browse`          | Public quiz catalog with type/genre filters, JSON upload, host/copy actions, plus live public rooms with 5s auto-refresh                         |
| `/history`         | Hosted-game analytics (Recharts) + locally tracked "Games You Played"                                                                            |
| `/host/new`        | Quiz Builder (type, genre, public toggle, drag-and-drop questions, 4 formats, timer slider, image upload, live player preview, draft autosave)   |
| `/host/library`    | Quiz Crate: host, edit, publish/unpublish, duplicate, delete quizzes                                                                             |
| `/host/[code]`     | Host lobby (QR code, pulsing PIN, settings, password, public toggle) + full game screens + host control bar                                      |
| `/_design`         | Dev-only design system playground (disabled in production builds unless `NEXT_PUBLIC_ENABLE_DESIGN_ROUTE=1`)                                     |

---

## Socket Event Protocol

All payloads are defined once in [`packages/shared/src/schemas.ts`](./packages/shared/src/schemas.ts) and validated with Zod on the server and client.

### Client → Server

| Event                                                                                | Payload                                                                           | Ack (callback)                                                                           |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `room:create`                                                                        | `{ quizId, ownerKey?, settings? }` (signed-in socket handshake `auth.token` identifies the account) | `{ ok:true, code, hostToken, role:'host' }` or `{ ok:false, error }`                     |
| `room:check`                                                                         | `{ code }`                                                                        | `{ exists, locked?, phase?, quizTitle?, requiresPassword?, isPublic?, playerCount? }`    |
| `room:join`                                                                          | `{ code, name, avatarSeed, role:'player'\|'spectator', password? }`               | `{ ok:true, playerId, reconnectToken, role, name, avatarSeed }` or `{ ok:false, error }` |
| `room:rejoin`                                                                        | `{ code, playerId, reconnectToken }` or `{ code, hostToken }`                     | `{ ok:true, role }` or `{ ok:false, error }`                                             |
| `room:leave`                                                                         | -                                                                                 | - (leaves Socket.IO rooms and marks participant disconnected)                           |
| `host:start` / `host:next` / `host:skip` / `host:pause` / `host:resume` / `host:end` | `{ code? }`                                                                       | -                                                                                        |
| `host:kick`                                                                          | `{ playerId }`                                                                    | -                                                                                        |
| `host:lock`                                                                          | `{ locked }`                                                                      | -                                                                                        |
| `host:settings`                                                                      | `{ autoAdvance?, showLeaderboardEachRound?, isPublic?, password?: string\|null }` | -                                                                                        |
| `answer:submit`                                                                      | `{ questionIndex, choice: number[] }`                                             | -                                                                                        |
| `time:ping`                                                                          | `{ t0 }`                                                                          | - (replies with `time:pong` event)                                                       |

### Server → Client

| Event                | Payload                                                                                                                                   | Recipients                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `room:state`         | Full snapshot (`RoomStateSnapshot`) - no correct answers unless revealing                                                                 | Joining/rejoining socket      |
| `lobby:update`       | `{ players[], totalPlayers?, spectatorCount, locked, settings }` (player list capped at 100)                                            | Room                          |
| `game:countdown`     | `{ startsAt, endsAt, questionIndex, totalQuestions }`                                                                                     | Room                          |
| `question:show`      | `{ index, total, text, type, options[], imageUrl?, timeLimitS, startsAt, endsAt }` (**no `correct`**)                                     | Room                          |
| `answer:ack`         | `{ accepted, reason? }`                                                                                                                   | Submitting player             |
| `question:progress`  | Host/spectators: `{ answeredCount, totalPlayers, newlyAnsweredIds[], liveDistribution[] }`; players: `{ answeredCount, totalPlayers }` only | Room (role-filtered)          |
| `question:result`    | Host/spectators: `{ questionIndex, correct[], distribution[], perPlayer[] }`; player: `{ questionIndex, correct[], distribution[], you }` | Room (role-filtered)          |
| `leaderboard:update` | `{ top[], you?: { rank, previousRank?, score, streak } }`                                                                                 | Room (`you` only for players) |
| `game:paused`        | `{ pausedAt, remainingMs, reason }`                                                                                                       | Room                          |
| `game:resumed`       | `{ endsAt }`                                                                                                                              | Room                          |
| `game:podium`        | `{ podium[], leaderboard[], stats }`                                                                                                      | Room                          |
| `game:ended`         | `{ podium[], leaderboard[], stats }`                                                                                                      | Room                          |
| `player:kicked`      | `{ reason }`                                                                                                                              | Kicked socket                 |
| `error`              | `{ code, message }`                                                                                                                       | Requesting socket             |
| `time:pong`          | `{ t0, serverNow }`                                                                                                                       | Requesting socket             |

### REST API

| Method & Path                                                                                                                                               | Description                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /health`                                                                                                                                               | Health probe                                                                                                                                     |
| `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`                                                                                                     | Username and password login (optional `guestOwnerKey` claims guest quizzes/history), session lookup (`Authorization: Bearer <token>`), logout    |
| `POST /quizzes`, `GET /quizzes?ownerKey=`, `GET /quizzes/:id?ownerKey=`, `PUT /quizzes/:id`, `DELETE /quizzes/:id?ownerKey=`, `POST /quizzes/:id/duplicate` | Quiz CRUD (Zod validated; scoped to the signed-in bearer account when present, otherwise guest `ownerKey`); duplicate also copies public quizzes |
| `GET /quizzes/public?quizType=&genre=&ownerKey=`, `GET /quizzes/public/:id?ownerKey=`                                                                       | Public quiz catalog and preview detail (answers stripped; includes view/like counts and viewer liked state)                                      |
| `POST /quizzes/:id/view`, `PUT /quizzes/:id/like`                                                                                                           | Increment total views for a public quiz; add or remove a deduplicated like (`{ liked: boolean, ownerKey? }`)                                     |
| `GET /rooms/public`, `GET /rooms/:code/check`                                                                                                               | Public room listing + landing PIN validation                                                                                                     |
| `POST /uploads`                                                                                                                                             | Multipart image upload (PNG/JPG/WEBP/GIF ≤ 1MB, magic-byte validated) → `{ url: "/uploads/<file>" }`; served statically at `/uploads/`                 |
| `GET /history?ownerKey=`, `GET /history/:gameId?ownerKey=`, `GET /history/player/:playerId`                                                                 | Hosted game summaries and analytics (scoped to bearer account or guest `ownerKey`), player history (requires the owning account/ownerKey or the player's `x-player-token`; history keeps quiz title/question snapshots after edits or deletion) |

---

## Scripts & Testing

| Command                                        | What it does                                                                                                                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                     | Run web + server together                                                                                                                                                                         |
| `pnpm build`                                   | Build shared → server → web (Next standalone output)                                                                                                                                              |
| `pnpm lint` / `pnpm format` / `pnpm typecheck` | ESLint, Prettier, TypeScript across workspaces                                                                                                                                                    |
| `pnpm test`                                    | Vitest unit/socket suites (scoring, state machine, API/auth, uploads, hardening, spectators, history, Redis store/locks; Postgres integration suite is skipped unless `TEST_DATABASE_URL` is set) |
| `TEST_DATABASE_URL=postgres://... pnpm test:postgres` | Run the Postgres integration suite against a real disposable PostgreSQL database (migrations, quiz likes/views, auth/session expiry, history snapshots/privacy, owner claims) |
| `pnpm e2e`                                     | Playwright end-to-end suite (Chromium, starts server+web, 12 tests: lobby, full game + bots, chaos/reconnect, accessibility, host controls, question formats, spectator/browse/password, history) |
| `pnpm bots -- --demo --count 50`               | Create a demo quiz/room and play a full headless game with 50 bots                                                                                                                                |
| `pnpm bots -- --code 123456 --count 100`       | Join an existing live room with N bots                                                                                                                                                            |
| `./scripts/fetch-assets.sh`                    | Download assets with stable verified URLs (Noto animated emoji); remaining slots listed as TODOs in [`ASSETS.md`](./ASSETS.md)                                                                    |

---

## Project Structure

```text
quizblast/
├─ project.md / DECISIONS.md / CREDITS.md / ASSETS.md / README.md
├─ .dockerignore / .env.example / pnpm-workspace.yaml
├─ frontend/                             # Next.js App Router + Tailwind v4 + Zustand + Motion/GSAP/Recharts
│  ├─ app/                               # /, login, join, play, spectate, browse, history, host/*, api/lan-origins, _design
│  ├─ components/ (ui/, game/, host/, player/, spectator/, join/, browse/, history/, auth/, fx/)
│  ├─ lib/ (api, socket, store, clock, session, sound, fx, media, playedGames, ...)
│  ├─ public/assets/ (lottie/, sfx/, music/, img/, fonts/)
│  ├─ Dockerfile                         # standalone web image
│  └─ docker-compose.yml                 # frontend-only Compose environment
├─ backend/                              # Fastify + Socket.IO + Drizzle
│  ├─ src/game/ (Room, stateMachine, scoring, timers)
│  ├─ src/store/ (QuizStore, Memory/Postgres, RoomStore, Memory/Redis, RoomOwnerLock, HistoryStore)
│  ├─ src/http/ (health, auth, quizzes, rooms, uploads, history, origin/CORS)
│  ├─ src/history/analytics.ts
│  ├─ src/db/ (schema, client, migrations)
│  ├─ nginx.conf                         # reverse proxy → single server instance
│  ├─ Dockerfile                         # API image
│  └─ docker-compose.yml                 # backend Compose environment (postgres, redis, server, proxy)
├─ packages/shared/                      # Zod contracts, socket event names, scoring fn, room code utils
├─ quizzes/                              # Sample public quiz JSON uploads
├─ scripts/ (bots.ts, fetch-assets.sh)
└─ e2e/                                  # Playwright specs
```

---

## Assets & Art Policy

No AI-generated art or sound is produced by the codebase. Any optional Lottie animations, sound effects, music loops, grain textures and illustrations are consumed by fixed filenames from [`ASSETS.md`](./ASSETS.md), with graceful CSS/SVG/silent fallbacks whenever a file is missing. Fonts (Bricolage Grotesque, Figtree, Space Mono), DiceBear avatars and Lucide icons are loaded via `next/font` / local npm packages and credited in [`CREDITS.md`](./CREDITS.md).
