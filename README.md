# QuizBlast — Real-Time Multiplayer Quiz Platform

A Kahoot/Mentimeter-style live party quiz: a host builds quizzes and opens a **6-digit room code**, players and spectators join from their own devices, every device sees the same question with a server-synced countdown, answers are scored on the server by correctness + speed, and the leaderboard reshuffles live until the podium.

> Complete specification, phase plan and hard rules live in [`project.md`](./project.md). Technical decisions are logged in [`DECISIONS.md`](./DECISIONS.md), asset slots in [`ASSETS.md`](./ASSETS.md), and licenses in [`CREDITS.md`](./CREDITS.md). Public deployment instructions for Vercel + a backend container host are in [`DEPLOYMENT.md`](./DEPLOYMENT.md).

---

## Quick Start (Docker Compose)

Frontend and backend have separate Docker Compose environments so each side can be built, deployed, and restarted independently:

- `frontend/` — Next.js standalone web app (`frontend/Dockerfile`, `frontend/docker-compose.yml`)
- `backend/` — Fastify + Socket.IO API, Postgres, Redis and nginx (`backend/Dockerfile`, `backend/docker-compose.yml`)

```bash
cp .env.example .env

# 1. Backend (API on port 4000, Postgres/Redis internal)
docker compose -f backend/docker-compose.yml --env-file .env up --build -d

# 2. Frontend (web UI on port 3000)
docker compose -f frontend/docker-compose.yml --env-file .env up --build -d
```

Then open **http://localhost:3000**.

> **Joining from a phone on the same Wi-Fi?** Just open the lobby. When the host page is opened at `http://localhost:3000`, the web app asks `/api/lan-origins` for the machine's LAN IP (e.g. `192.168.1.73`) and builds the QR code and join link from that address automatically. Phone browsers then talk to `<lan-ip>:4000`, with LAN origins allowed by the server. The Docker `web` service uses `network_mode: host` so it can read the host's real Wi-Fi/Ethernet interface; if you run behind a tunnel/custom domain, set `NEXT_PUBLIC_PUBLIC_URL`, `NEXT_PUBLIC_SERVER_URL`, and `CORS_ORIGIN`, then rebuild the frontend with `docker compose -f frontend/docker-compose.yml --env-file .env up --build -d`.

What comes up:

| Service                | Compose file                  | Port (host)     | Description                                                     |
| ---------------------- | ----------------------------- | --------------- | --------------------------------------------------------------- |
| `web`                  | `frontend/docker-compose.yml` | `3000`          | Next.js standalone production build (UI)                        |
| `proxy`                | `backend/docker-compose.yml`  | `4000`          | Nginx sticky reverse proxy in front of 2 `server` replicas      |
| `server` (×2 replicas) | `backend/docker-compose.yml`  | internal `4000` | Fastify + Socket.IO API, Redis adapter + room-owner locks       |
| `postgres`             | `backend/docker-compose.yml`  | internal `5432` | PostgreSQL 16 — quizzes, questions, game history                |
| `redis`                | `backend/docker-compose.yml`  | internal `6379` | Room snapshots with TTL, Socket.IO adapter pub/sub, owner locks |

The browser talks to the game server at `NEXT_PUBLIC_SERVER_URL` (default `http://localhost:4000`; loopback hosts are auto-rewritten to the page hostname when opened from a LAN IP). Stop the frontend with `docker compose -f frontend/docker-compose.yml --env-file .env down`; stop the backend and remove its volumes with `docker compose -f backend/docker-compose.yml --env-file .env down -v`.

> **Notes:** `uploads` is a shared named volume so image questions uploaded on one server replica work on the other. The sticky proxy pins Socket.IO sessions, while `@socket.io/redis-adapter` broadcasts events across both server replicas and `RedisStore` serializes live rooms to `quizblast:room:<code>` with a 24h TTL. Each room's timer ownership is held via `SET quizblast:room:<code>:owner <instanceId> NX PX 5000` with a 2s heartbeat.

---

## Local Development (without Docker)

Requirements: **Node.js ≥ 20.9** (Node 22 LTS recommended) and **pnpm** (`corepack enable`).

```bash
pnpm install
pnpm dev
```

- Web: http://localhost:3000
- Server: http://localhost:4000 (`GET /health` → `{ "status": "ok", ... }`)
- `pnpm dev` runs `frontend` and `backend` together via `concurrently`.

**No Docker?** Just start the server without `DATABASE_URL`/`REDIS_URL`:

- Quiz store, history store and room store fall back to in-memory implementations (data resets on restart).
- To use real Postgres + Redis locally, start them from the backend compose file (e.g. `docker compose -f backend/docker-compose.yml --env-file .env up -d postgres redis`) and export the variables from `.env.example` (or place a `.env` in the repo root). The server auto-runs `CREATE TABLE IF NOT EXISTS` migrations at boot.

---

## Environment Variables

| Variable                                              | Used by          | Default                                    | Description                                                                                                         |
| ----------------------------------------------------- | ---------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                        | server           | _unset_                                    | PostgreSQL connection string. When unset, in-memory quiz/history stores are used.                                   |
| `REDIS_URL`                                           | server           | _unset_                                    | Redis connection string. Enables `RedisStore`, Socket.IO Redis adapter, and room-owner locks.                       |
| `PORT`                                                | server           | `4000`                                     | HTTP + Socket.IO port.                                                                                              |
| `HOST`                                                | server           | `0.0.0.0`                                  | Bind host.                                                                                                          |
| `CORS_ORIGIN`                                         | server           | `http://localhost:3000`                    | Comma-separated extra allowed browser origins. Loopback and private LAN origins are always allowed for phone joins. |
| `UPLOADS_DIR`                                         | server           | `backend/uploads` (Docker: `/app/uploads`) | Where uploaded question images are stored and served from `/uploads/<file>`.                                        |
| `INSTANCE_ID`                                         | server           | auto-generated from PID                    | Identity used in Redis room-owner lock keys.                                                                        |
| `NEXT_PUBLIC_SERVER_URL`                              | web (build-time) | `http://localhost:4000`                    | Game server origin for browser fetches and Socket.IO. Loopback hosts auto-swap to the page hostname on LAN access.  |
| `NEXT_PUBLIC_PUBLIC_URL`                              | web (build-time) | _unset_                                    | Optional fixed public web origin printed in host-lobby QR/link (useful behind a tunnel/domain).                     |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | compose          | `quizblast`                                | Postgres container credentials used by `backend/docker-compose.yml`.                                                |

### Phone can't join

- **QR code / join link:** when the host screen is opened on `localhost`, the web app automatically detects the machine's private LAN IPv4 address via `/api/lan-origins` and uses it in the QR code and join link (`http://<lan-ip>:3000/join/<code>`). No `localhost` warning is needed.
- **Phone network:** make sure the phone is on the same Wi-Fi/network and your firewall allows TCP ports `3000` and `4000`. The web app automatically points API/Socket.IO calls at `http://<lan-ip>:4000`, and the server allows localhost/private LAN origins.
- **Docker:** the `web` container uses `network_mode: host` so it can see the host's Wi-Fi/Ethernet and Docker bridge interfaces (bridges are filtered out). Rebuild after pulling changes with `docker compose -f frontend/docker-compose.yml --env-file .env up --build -d` (and `docker compose -f backend/docker-compose.yml --env-file .env up --build -d` for backend changes).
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

  subgraph Edge["Nginx sticky proxy (port 4000)"]
    N[ip_hash upstream]
  end

  subgraph Server["Fastify + Socket.IO replicas"]
    A1[Server replica A]
    A2[Server replica B]
    R[Room state machine<br/>pure TS + injected timers]
    AD[Socket.IO Redis adapter]
  end

  PG[(PostgreSQL<br/>quizzes · games · game_players · game_answers)]
  RD[(Redis<br/>room:{code} JSON TTL · pub/sub · owner lock)]
  FS[(Shared uploads volume<br/>/uploads)]

  H & P & S & B --> UI
  UI -->|REST /quizzes /rooms /history /uploads| N
  UI <-->|Socket.IO| N
  N --> A1 & A2
  A1 & A2 --> R
  A1 & A2 --> AD
  AD <--> RD
  A1 & A2 <--> PG
  A1 & A2 <--> FS
```

Key mechanics:

- **Authoritative server:** all timing (`startsAt` / `endsAt` epoch ms), correctness, points, streaks and ranks are decided on the server. Public question payloads strip `correct` until the reveal.
- **Clock sync:** clients send 5 `time:ping`s on connect (and every 30s), pick the lowest-RTT sample, compute `offset = serverNow + rtt/2 − receiveTime`, and drive countdowns/timer bars with `requestAnimationFrame`.
- **Room state machine:** `LOBBY → COUNTDOWN(3s) → QUESTION_ACTIVE → QUESTION_RESULT → LEADERBOARD → (next question | PODIUM) → ENDED`, with PAUSED overlaid on countdown/question. Early finish fires when every connected player has answered.
- **Duplicate prevention:** `answers: Map<questionIndex, Map<playerId, Answer>>`; first valid submission wins, later ones get `answer:ack { accepted:false, reason:"duplicate" }`.
- **Scoring:** `base = round(1000 * (1 - (responseMs / timeLimitMs) / 2))` for a correct single-choice answer (1000 at 0ms → 500 at the limit), plus `min(streak, 5) * 100` bonus; wrong = 0 and streak resets. Multiple-select scores `base * (correctPicked - wrongPicked) / totalCorrect`, floored at 0, with streak bonus only on an exact match. Answers within `timeLimitMs + 300ms` grace are accepted.
- **Reconnection:** player/host credentials (`reconnectToken` / `hostToken`) live in `localStorage`; Socket.IO auto-reconnects and re-emits `room:rejoin` for a full `room:state` snapshot. Host absence auto-pauses after 10s and ends the room after 5 min.
- **History:** when a game ends, the room's full player × question answer matrix is persisted once; `/history` computes per-player accuracy/avg response and hardest-question rankings.

---

## Screen Routes

| Route              | Purpose                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`                | Landing with giant 6-digit PIN pad, shake-on-error, links to Browse / History / Hosting                                                          |
| `/join/[code]`     | Pick nickname + DiceBear avatar, choose Playing or Spectating, enter room password if locked                                                     |
| `/play/[code]`     | Phone-first player screen: lobby, countdown, answer tiles (MCQ / True-False / multi-select / image), locked-in, result wash, leaderboard, podium |
| `/spectate/[code]` | Read-only spectator screen: live question, live answer distribution bars, result, leaderboard, podium                                            |
| `/browse`          | Public room browser with animated cards, live counts, 5s auto-refresh                                                                            |
| `/history`         | Hosted-game analytics (Recharts) + locally tracked "Games You Played"                                                                            |
| `/host/new`        | Quiz Forge creator (drag-and-drop questions, 4 formats, timer slider, image upload, live player preview, draft autosave)                         |
| `/host/library`    | Quiz Vault: host, edit, duplicate, delete quizzes                                                                                                |
| `/host/[code]`     | Host lobby (QR code, pulsing PIN, settings, password, public toggle) + full game screens + host control bar                                      |
| `/_design`         | Dev-only design system playground (disabled in production builds unless `NEXT_PUBLIC_ENABLE_DESIGN_ROUTE=1`)                                     |

---

## Socket Event Protocol

All payloads are defined once in [`packages/shared/src/schemas.ts`](./packages/shared/src/schemas.ts) and validated with Zod on the server and client.

### Client → Server

| Event                                                                                | Payload                                                                           | Ack (callback)                                                                           |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `room:create`                                                                        | `{ quizId, settings? }`                                                           | `{ ok:true, code, hostToken, role:'host' }` or `{ ok:false, error }`                     |
| `room:check`                                                                         | `{ code }`                                                                        | `{ exists, locked?, phase?, quizTitle?, requiresPassword?, isPublic?, playerCount? }`    |
| `room:join`                                                                          | `{ code, name, avatarSeed, role:'player'\|'spectator', password? }`               | `{ ok:true, playerId, reconnectToken, role, name, avatarSeed }` or `{ ok:false, error }` |
| `room:rejoin`                                                                        | `{ code, playerId, reconnectToken }` or `{ code, hostToken }`                     | `{ ok:true, role }` or `{ ok:false, error }`                                             |
| `host:start` / `host:next` / `host:skip` / `host:pause` / `host:resume` / `host:end` | `{ code? }`                                                                       | —                                                                                        |
| `host:kick`                                                                          | `{ playerId }`                                                                    | —                                                                                        |
| `host:lock`                                                                          | `{ locked }`                                                                      | —                                                                                        |
| `host:settings`                                                                      | `{ autoAdvance?, showLeaderboardEachRound?, isPublic?, password?: string\|null }` | —                                                                                        |
| `answer:submit`                                                                      | `{ questionIndex, choice: number[] }`                                             | —                                                                                        |
| `time:ping`                                                                          | `{ t0 }`                                                                          | — (replies with `time:pong` event)                                                       |

### Server → Client

| Event                | Payload                                                                                                                                   | Recipients                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `room:state`         | Full snapshot (`RoomStateSnapshot`) — no correct answers unless revealing                                                                 | Joining/rejoining socket      |
| `lobby:update`       | `{ players[], spectatorCount, locked, settings }`                                                                                         | Room                          |
| `game:countdown`     | `{ startsAt, endsAt, questionIndex, totalQuestions }`                                                                                     | Room                          |
| `question:show`      | `{ index, total, text, type, options[], imageUrl?, timeLimitS, startsAt, endsAt }` (**no `correct`**)                                     | Room                          |
| `answer:ack`         | `{ accepted, reason? }`                                                                                                                   | Submitting player             |
| `question:progress`  | Host/spectators: `{ answeredCount, totalPlayers, answeredIds[], liveDistribution[] }`; players: `{ answeredCount, totalPlayers }` only    | Room (role-filtered)          |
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

| Method & Path                                                                                                                                               | Description                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                                                                                                                               | Health probe                                                                                                     |
| `POST /quizzes`, `GET /quizzes?ownerKey=`, `GET /quizzes/:id?ownerKey=`, `PUT /quizzes/:id`, `DELETE /quizzes/:id?ownerKey=`, `POST /quizzes/:id/duplicate` | Quiz CRUD (Zod validated, ownerKey scoped)                                                                       |
| `GET /rooms/public`, `GET /rooms/:code/check`                                                                                                               | Public room listing + landing PIN validation                                                                     |
| `POST /uploads`                                                                                                                                             | Multipart image upload (PNG/JPG/WEBP/GIF ≤ 4MB) → `{ url: "/uploads/<file>" }`; served statically at `/uploads/` |
| `GET /history?ownerKey=`, `GET /history/:gameId?ownerKey=`, `GET /history/player/:playerId`                                                                 | Hosted game summaries, analytics (players/hardest questions), player history                                     |

---

## Scripts & Testing

| Command                                        | What it does                                                                                                                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                     | Run web + server together                                                                                                                                                                         |
| `pnpm build`                                   | Build shared → server → web (Next standalone output)                                                                                                                                              |
| `pnpm lint` / `pnpm format` / `pnpm typecheck` | ESLint, Prettier, TypeScript across workspaces                                                                                                                                                    |
| `pnpm test`                                    | Vitest unit/socket suites (scoring, state machine, API, uploads, hardening, spectators, history, Redis store/locks)                                                                               |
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
│  ├─ app/                               # /, join, play, spectate, browse, history, host/*, api/lan-origins, _design
│  ├─ components/ (ui/, game/, host/, player/, spectator/, join/, browse/, history/, fx/)
│  ├─ lib/ (api, socket, store, clock, session, sound, fx, media, playedGames, ...)
│  ├─ public/assets/ (lottie/, sfx/, music/, img/, fonts/)
│  ├─ Dockerfile                         # standalone web image
│  └─ docker-compose.yml                 # frontend-only Compose environment
├─ backend/                              # Fastify + Socket.IO + Drizzle
│  ├─ src/game/ (Room, stateMachine, scoring, timers)
│  ├─ src/store/ (QuizStore, Memory/Postgres, RoomStore, Memory/Redis, RoomOwnerLock, HistoryStore)
│  ├─ src/http/ (health, quizzes, rooms, uploads, history, origin/CORS)
│  ├─ src/history/analytics.ts
│  ├─ src/db/ (schema, client, migrations)
│  ├─ nginx.conf                         # sticky proxy → server replicas
│  ├─ Dockerfile                         # API image
│  └─ docker-compose.yml                 # backend Compose environment (postgres, redis, server, proxy)
├─ packages/shared/                      # Zod contracts, socket event names, scoring fn, room code utils
├─ scripts/ (bots.ts, fetch-assets.sh)
└─ e2e/                                  # Playwright specs
```

---

## Assets & Art Policy

No AI-generated art or sound is produced by the codebase. Any optional Lottie animations, sound effects, music loops, grain textures and illustrations are consumed by fixed filenames from [`ASSETS.md`](./ASSETS.md), with graceful CSS/SVG/silent fallbacks whenever a file is missing. Fonts (Bricolage Grotesque, Figtree, Space Mono), DiceBear avatars and Lucide icons are loaded via `next/font` / local npm packages and credited in [`CREDITS.md`](./CREDITS.md).
