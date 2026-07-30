# Deploy skyprep-livesession-api (Vercel + Neon)

Live session API (Agora/LiveKit tokens, meeting lifecycle, whiteboard archive). Classroom calls this via `LIVESESSION_API_*`.

| | Staging | Production |
|---|---------|------------|
| **Git branch** | `develop` | `main` |
| **Vercel scope** | Preview | Production |
| **Env template** | `.env.example` (Preview scope) | `.env.example` (Production scope) |
| **Neon branch** | `develop` (separate DB) | `main` |
| **Public URL** | `https://livesession-api-dev.skyprepaero.com` | `https://livesession-api.skyprepaero.com` |

`LIVESESSION_API_KEY` and `JOIN_TICKET_SECRET` must match **skyprep-classroom-backend** for that environment.

---

## Staging (`develop`)

1. **Neon** — create branch `develop` for livesession (not classroom or test DB). Copy **pooled** `DATABASE_URL`.

2. **Vercel** — import repo, Production Branch = `main`.
   - **Framework Preset:** Other (or `framework: null` from `vercel.json`)
   - **Install / Build / Output:** from `vercel.json` — do not set Output to `dist`
   - `outputDirectory` is `public` (placeholder; API runs from `api/index.js`)
   - **Build Command:** `npm run build` (Prisma migrate)

3. **Preview env vars** — copy `.env.example` (scope **Preview**; replace localhost URLs — see file comments).
   - `DATABASE_URL` must be set **during build** (migrations run in `npm run build`).
   - Set `LIVESESSION_API_KEY`, `JOIN_TICKET_SECRET`, `AGORA_*`, `MEDIA_API_*`.
   - Set `LIVESESSION_PUBLIC_URL` to the deployed API origin (same as custom domain or `*.vercel.app` URL).

4. **Push** `develop` → build log should show `prisma generate` and `prisma migrate deploy`.

5. **Classroom Preview** — set matching `LIVESESSION_API_BASE_URL`, `LIVESESSION_API_KEY`, `JOIN_TICKET_SECRET`, `LIVESESSIONS_FRONTEND_URL`.

6. **Livesessions SPA (Preview)** — set `VITE_LIVESESSION_API_URL` to this service URL.

7. **Verify**
   ```bash
   curl https://YOUR-LIVESESSION-API/
   curl -H "x-livesession-api-key: YOUR_KEY" https://YOUR-LIVESESSION-API/api/v1/health
   ```

Optional domain: Vercel → Domains → `livesession-api-dev.skyprepaero.com` on branch `develop`.

---

## Production (`main`)

1. Neon **main** branch + pooled `DATABASE_URL` (Production env vars only).

2. New `LIVESESSION_API_KEY` and `JOIN_TICKET_SECRET` (do not reuse staging).

3. Merge `develop` → `main`, push.

4. Point classroom Production and livesessions SPA at production URLs.

---

## Build

`vercel.json` runs `npm run build`:

```json
"build": "prisma generate && prisma migrate deploy",
"vercel-build": "npm run build"
```

`postinstall` only runs `prisma generate` — **migrations require the build step**.

---

## Whiteboard WebSocket (important)

Real-time whiteboard sync uses a **WebSocket** upgrade on `/api/v1/whiteboard/connect/:meetingUuid`. Vercel serverless **does not support persistent WebSockets**.

| Feature | Vercel deployment |
|---------|-------------------|
| Meeting create/join, Agora/LiveKit tokens | Works |
| Meeting events, duration limits, end/archive | Works |
| Whiteboard snapshot + PNG archive upload | Works (HTTP) |
| Live collaborative whiteboard sync | **Does not work** on Vercel alone |

For full whiteboard sync in staging/production, run the API on a **long-lived Node host** (Railway, Fly.io, VPS, etc.) using `npm start` → `src/server.js`, which attaches the WebSocket handler. You can still use the same env vars and database; only the runtime platform differs.

REST-only deployment on Vercel is fine for video calls without live whiteboard sync.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `No Output Directory named "public"` | Pull latest `vercel.json` + `public/.gitkeep`; clear Output Directory override in Vercel dashboard |
| Migrations never ran | Build log has no `migrate deploy` → set Build Command to `npm run build`; ensure `DATABASE_URL` on Preview |
| P1002 advisory lock on build | Use pooled `DATABASE_URL` for runtime; set `DIRECT_URL` for migrations |
| 401 from classroom | `LIVESESSION_API_KEY` mismatch between services |
| 503 “API key not configured” | Set `LIVESESSION_API_KEY` on Vercel (`NODE_ENV=production`) |
| Whiteboard won't connect | Expected on Vercel — use a Node host for WebSocket support (see above) |
| Wrong join URL | Set `LIVESESSION_PUBLIC_URL` to the public API origin |

---

## Shared secrets (must align)

```
classroom LIVESESSION_API_KEY  = livesession LIVESESSION_API_KEY
classroom JOIN_TICKET_SECRET   = livesession JOIN_TICKET_SECRET
classroom MEDIA_API_KEY        = livesession MEDIA_API_KEY = media-api MEDIA_API_KEY
```
