# Deploying QuizMeUp publicly

QuizMeUp has two deployable pieces:

- **`frontend/`** - Next.js app. Deploy this to **Vercel** (or any static/Node host).
- **`backend/`** - Fastify + Socket.IO server with long-lived WebSockets, room timers, Postgres and Redis. Deploy this as a single long-running container on **Render / Railway / Fly.io / a VPS**; it cannot run reliably as Vercel serverless functions.

The game uses two HTTPS origins by design:

```text
https://quiz.example.com      -> Vercel frontend
https://api.quiz.example.com  -> backend container
```

Everything in the app already supports this split (`NEXT_PUBLIC_SERVER_URL`, `NEXT_PUBLIC_PUBLIC_URL`, `CORS_ORIGIN`, and the `/api/lan-origins` route is simply unused on public origins).

---

## 1. Deploy the backend first (Render example)

You need a public HTTPS URL for the backend before deploying the frontend. Render is used below; Railway/Fly/VPS work the same way by deploying `backend/Dockerfile` with repository root as the build context. Do **not** run the Docker image as serverless functions.

### 1.1 Create Postgres and Redis

1. In Render, create a **PostgreSQL** instance (or use Neon/Supabase).
2. Create a **Redis** instance (or use Upstash Redis).
3. Copy their connection URLs:
   - `DATABASE_URL` - e.g. `postgres://user:pass@host:5432/db?sslmode=require` for external/managed Postgres. (`sslmode=require` is supported.)
   - `REDIS_URL` - e.g. `rediss://default:pass@host:6379` for TLS Redis. Redis is optional for a single backend instance, but recommended so rooms survive restarts. Run one backend instance per deployment; live room timers are not coordinated across replicas.

### 1.2 Create the backend web service

1. Render Dashboard → **New → Web Service** → connect this Git repository.
2. Set:
   - **Language/Runtime:** Docker
   - **Root Directory:** leave empty / repository root
   - **Dockerfile Path:** `backend/Dockerfile`
   - **Docker Context:** `.` (repository root - required for `pnpm-workspace.yaml` and `packages/shared`)
   - **Health Check Path:** `/health`
   - **Instance type:** any always-on instance. Avoid free instances that spin down: sleeping instances kill active rooms and WebSockets.
3. Add a persistent disk (needed so uploaded question images survive restarts):
   - **Mount path:** `/app/uploads`
   - Any size ≥ 1 GB.
4. Add environment variables:

```env
NODE_ENV=production
HOST=0.0.0.0
TRUST_PROXY=1
DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/DB?sslmode=require
REDIS_URL=rediss://USER:PASSWORD@HOST:6379
CORS_ORIGIN=https://your-app.vercel.app
UPLOADS_DIR=/app/uploads
```

Notes:

- Do **not** set `PORT` manually unless your provider requires it; `backend/src/index.ts` uses `process.env.PORT ?? 4000`. Render injects `PORT` automatically and the Docker healthcheck follows `$PORT`.
- `TRUST_PROXY=1` makes per-IP rate limits read the provider/proxy `X-Forwarded-For` header. Only enable it when the backend is behind a trusted proxy; unset it for direct public connections.
- `CORS_ORIGIN` is comma-separated. Add every public frontend origin that should call the API (Vercel production domain and custom domain). The private-LAN auto-allow rule does not cover public domains.
- Cookies are not used; authentication uses Socket.IO tokens/localStorage.
- Postgres tables are created automatically at boot (`ensurePostgresSchema`); expired sessions are cleaned up periodically.
- If your provider does not support persistent disks, uploaded images will disappear on redeploys; everything else still works. Uploads are validated and capped at 1MB; use a persistent disk or object storage in production.

5. Deploy and confirm:

```bash
curl https://<your-backend>.onrender.com/health
# {"status":"ok","service":"QuizMeUp", ...}
```

If you use a custom API domain (`api.example.com`), add it in Render → Settings → Custom Domains and note the final HTTPS URL for the frontend variables below.

> Single-instance deployment: run exactly one always-on backend instance (or one per environment). Redis is used for room snapshots and restart recovery; live game timers and Socket.IO rooms are authoritative in that single process. Do not scale the backend to multiple replicas without redesigning room ownership/routing.

---

## 2. Deploy the frontend on Vercel

### Option A - Vercel Dashboard (recommended)

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Vercel Dashboard → **Add New → Project** → import the repository.
3. Configure the project **before** deploying:
   - **Framework Preset:** Next.js
   - **Root Directory:** click Edit and choose **`frontend`**
   - Keep **Include source files outside of the Root Directory in the Build Step** enabled - this is required because `packages/shared` lives at the repository root. (Enabled by default on new projects.)
   - **Node.js Version:** 22.x (or ≥ 20.9)
   - Build/Install commands: leave defaults. `frontend/vercel.json` already sets the build command to build `@quizblast/shared` before `@quizblast/web`. Vercel auto-detects the pnpm workspace and root `pnpm-lock.yaml`.
4. Add **Environment Variables** (Production and Preview if you test previews):

```env
NEXT_PUBLIC_SERVER_URL=https://<your-backend>.onrender.com
# Optional; add it once you know your Vercel production/custom domain:
# NEXT_PUBLIC_PUBLIC_URL=https://<your-project>.vercel.app
```

- `NEXT_PUBLIC_SERVER_URL` must be the **HTTPS** backend URL (no trailing slash). It is baked into the browser bundle at build time.
- `NEXT_PUBLIC_PUBLIC_URL` is optional: it is used in the host lobby QR code and join link. If omitted, the browser's current public origin is used (which is already your Vercel domain). Set it if you want a fixed canonical/custom domain in QR codes.
- Do **not** put `DATABASE_URL`, `REDIS_URL`, or other backend secrets in Vercel.

5. Click **Deploy**.
6. After deployment, copy the production URL (e.g. `https://quizblast-xxxx.vercel.app`):
   - Add it to the backend's `CORS_ORIGIN` (comma-separated with any custom domain) and redeploy/restart the backend.
   - Optionally add `NEXT_PUBLIC_PUBLIC_URL=https://<production-domain>` in Vercel and trigger a redeploy so QR codes always use that exact domain.
   - Open the site, create/host a quiz, and scan the lobby QR from a phone on cellular data or another Wi-Fi.

### Option B - Vercel CLI

Run from the **repository root** (Vercel CLI must be invoked from the monorepo root):

```bash
pnpm dlx vercel@latest login
pnpm dlx vercel@latest link          # link the repo; create/select project
```

Then either set the project's Root Directory to `frontend` in the dashboard and deploy normally:

```bash
pnpm dlx vercel@latest --prod
```

Or set the project Root Directory in the Vercel Dashboard before running deploy. Configuration is driven by `frontend/vercel.json`.

### Custom domain (optional)

In Vercel → Project → Settings → Domains add e.g. `quiz.example.com`. Then:

- Update `NEXT_PUBLIC_PUBLIC_URL=https://quiz.example.com` in Vercel → redeploy (so QR codes use the new domain).
- Add `https://quiz.example.com` to backend `CORS_ORIGIN` → redeploy backend.

---

## 3. Final checklist

- [ ] `https://<backend>/health` returns `{"status":"ok",...}`
- [ ] Backend has `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGIN=https://<frontend-domain>`, `UPLOADS_DIR=/app/uploads`
- [ ] Backend has a persistent disk at `/app/uploads` (or you accept ephemeral uploads)
- [ ] Backend instance is always-on and supports WebSockets
- [ ] Vercel Root Directory = `frontend`, Include files outside root enabled, Node 22
- [ ] Vercel env `NEXT_PUBLIC_SERVER_URL=https://<backend>` (HTTPS), optional `NEXT_PUBLIC_PUBLIC_URL=https://<frontend>`
- [ ] Redeploy Vercel after changing any `NEXT_PUBLIC_*` env var
- [ ] Host page lobby QR points to `https://<frontend>/join/<code>` (not localhost)
- [ ] Phone on a different network can join, answer, and see the leaderboard

## Troubleshooting

- **Browser console CORS error:** add the exact frontend origin (`https://...`, no path/trailing slash) to backend `CORS_ORIGIN`, comma-separated if multiple, and restart the backend.
- **Socket.IO keeps polling/reconnecting:** ensure the provider allows WebSockets and is not proxying WebSocket upgrades away; don't use a serverless backend.
- **Vercel build can't find `@quizblast/shared`:** confirm Root Directory is `frontend` and "Include source files outside of the Root Directory in the Build Step" is enabled; `frontend/vercel.json` handles shared-before-web build order.
- **Changed env var but site still uses old API URL:** `NEXT_PUBLIC_*` values are build-time - trigger a redeploy in Vercel.
- **Images vanish after backend redeploy:** the backend disk is missing/ephemeral; mount a persistent disk at `/app/uploads` or move uploads to object storage.
- **Vercel Preview URLs fail CORS:** preview deployments get unique `*.vercel.app` hostnames. Either add each preview origin to `CORS_ORIGIN` or test production deployments.
