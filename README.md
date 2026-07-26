# skyprep-livesession-api

RTC accelerator for SkyPrep classroom live features. Creates meetings, snapshots participant allowlists, and issues provider join tokens.

## Features → providers

Configured via `LIVE_SESSION_FEATURE_PROVIDERS`:

| Feature | Default provider |
|---------|------------------|
| `live_class` | Agora |
| `buddy_mode` | LiveKit (later) |

Remap in env without code changes. Provider is frozen on each meeting at create time.

## Setup

```bash
cp .env.example .env
createdb skyprep_livesession
npm install
npm run db:deploy
npm run dev
```

Runs on port **4030** by default.

## Auth

- Service calls (create / get / end): header `x-livesession-api-key`
- Join: short-lived JWT ticket minted by classroom-backend (`JOIN_TICKET_SECRET` must match)

## API

- `POST /api/v1/meetings` — create meeting
- `GET /api/v1/meetings/:uuid`
- `POST /api/v1/meetings/:uuid/join` — body/header ticket → provider credentials
- `POST /api/v1/meetings/:uuid/end`
