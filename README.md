# RentShare clone

A working local copy of RentShare (رينت شير) — shared-housing marketplace (Arabic, RTL).
The frontend is the original vanilla-JS SPA; the backend is a dependency-free Node server that
re-implements the API with a JSON-file database seeded from the live site's data.

## Run

```bash
npm start            # http://localhost:3000  (PORT=xxxx to change)
npm run reset        # wipe data/db.json + uploads, back to the seed state
npm run seed         # rebuild data/seed.json from data/cap/* captures
```

Node 18+ required. No `npm install` needed.

## Demo accounts

| Role   | Email                | Password    |
|--------|----------------------|-------------|
| Admin  | admin@rentshare.sa   | Admin123!   |
| Owner  | khalid@demo.sa       | Owner123!   |
| Tenant | ahmed@demo.sa        | Tenant123!  |

Other owners (`abdullah`, `noura`, `faisal`, `reem`, `sultan`, `lama`, `haya` `@demo.sa`) use `Owner123!`.

## Production

Deployed on Cranl from this repo (Dockerfile build). Environment (see `.env.example`):

- `ADMIN_PASSWORD` — replaces the seed admin password on every boot.
- `LOCK_DEMO_ACCOUNTS=true` — gives every `@demo.sa` account a random password and ends its sessions, so the demo logins above do not work in production; their listings stay visible.
- `DATA_DIR=/data` — `db.json` and uploads, on a persistent volume. Run a single instance only (JSON-file database).
- Health check: `GET /healthz`.

## Layout

- `public/` — `index.html` + `static/` assets. `static/styles.css` is the single stylesheet (Airbnb-style design system: tokens, components, responsive rules); `static/core.js` holds the shared UI pieces (nav, tab bar, cards, rails, icons).
- `server.js` — HTTP server, sessions (cookie `rs_sid`), static files, `/uploads`.
- `lib/api.js` — all `/api/*` routes (auth, listings, bookings & sandbox payments, messaging with phone-number blocking, requests, reports, owner dashboard, admin).
- `lib/views.js` — builds the exact response shapes the frontend expects.
- `lib/guard.js` — blocks phone numbers / off-platform contact in messages, auto-suspends after 3 attempts in 7 days.
- `data/seed.json` — initial state; `data/db.json` — live state (git-ignored).

## Differences from the original

- Payments are sandbox only (confirm instantly).
- Geocoding and travel times are offline estimates (no Nominatim / OSRM calls).
- Outgoing email is queued in the admin outbox, never sent.
