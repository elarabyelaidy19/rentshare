# ShareRent clone

A working local copy of ShareRent (شير رنت) — shared-housing marketplace (Arabic, RTL).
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

The seed data has demo listings owned by `@demo.sa` accounts. Their logins are locked on every start (random passwords) and the seed admin account gets a random password unless `ADMIN_PASSWORD` is set. For a local demo only, start with `ALLOW_DEMO_ACCOUNTS=true` to keep the seed passwords.

## Production

Deployed on Cranl from this repo (Dockerfile build). Environment (see `.env.example`):

- `ADMIN_PASSWORD` — the site admin account's password (without it the account gets a random one on every boot).
- Demo accounts (`@demo.sa`) are always locked; `ALLOW_DEMO_ACCOUNTS=true` keeps them usable for a local demo only.
- `RESEND_API_KEY`, `MAIL_FROM`, `SITE_URL` — real email through Resend: 6-digit email verification (required before booking or publishing once set) and booking/listing notification emails. Without the key, emails stay queued and verification is off.
- `DATA_DIR=/data` — `db.json` and uploads, on a persistent volume. Run a single instance only (JSON-file database).
- Health check: `GET /healthz`.

## Private control panel (`/control`)

A separate dashboard for the platform owner only, at `https://<your-site>/control`.
Sign-in uses `CONTROL_EMAIL` + `CONTROL_PASSWORD` from the environment. It has its own cookie and session,
so no site account (including the site admin) can open it. Five failed logins in 15 minutes block that IP for 15 minutes.
If the variables are not set, the panel is disabled.

- **المتابعة (overview):** period filter (7/30/90 days / all) with change vs. the previous period, clients per day, booking funnel, client stages, client sources, time-of-day heatmap, "needs your attention" alerts, activity feed, and per-listing performance.
- **الموافقات (approvals):** with `LISTING_REVIEW` on (the default), a listing an owner publishes goes to `pending_review` and stays hidden until you approve it. Rejecting asks for a reason, which the owner gets as a notification. Owners can resubmit a rejected listing.
- **العملاء (clients):** every booking (with an account or as a guest from the booking link), housing request, and listing inquiry in one place, as a board or a table, with private notes per client, filters, and CSV export. Each client's stage is computed automatically from what actually happened:
  - **مهتم:** asked about a listing, started a booking without paying, or has an open housing request.
  - **دفع العمولة:** paid the commission and is waiting for the owner.
  - **تم الحجز:** the owner approved and the move-in date has not come yet.
  - **مغلقة:** move-in date passed (deal done), the owner declined or let the deadline pass, the owner deleted (archived) the listing, the listing filled up, an unpaid booking was left for 3 days, or the request was closed. The card shows which one.
- **الإعلانات (listings):** all listings in every status. You can approve, pause, re-publish, or archive.
- **الحسابات (accounts):** all registered users. You can verify an owner or disable a sign-in (a disabled user is signed out and cannot log in).

Listings that were already live before this change count as approved.

## Layout

- `public/` — `index.html` + `static/` assets. `static/styles.css` is the single stylesheet (Airbnb-style design system: tokens, components, responsive rules); `static/core.js` holds the shared UI pieces (nav, tab bar, cards, rails, icons).
- `server.js` — HTTP server, sessions (cookie `rs_sid`), static files, `/uploads`.
- `lib/control.js` + `public/control/` — the private control panel (API under `/api/control/*`).
- `lib/api.js` — all `/api/*` routes (auth, listings, bookings & sandbox payments, messaging with phone-number blocking, requests, reports, owner dashboard, admin).
- `lib/views.js` — builds the exact response shapes the frontend expects.
- `lib/guard.js` — blocks phone numbers / off-platform contact in messages, auto-suspends after 3 attempts in 7 days.
- `data/seed.json` — initial state; `data/db.json` — live state (git-ignored).

## Differences from the original

- Payments are sandbox only (confirm instantly).
- Geocoding and travel times are offline estimates (no Nominatim / OSRM calls).
- Outgoing email is queued in the admin outbox, never sent.

## Payments (Moyasar or Tap)

Set one gateway key to turn on real checkout. The payer is sent to the gateway's hosted page (cards, mada, Apple Pay, STC Pay) and comes back to `/pay/return`. A payment counts only when the server fetches the invoice/charge from the gateway and it is paid for this payment and amount. Refunds (declined or expired bookings, cancelled bookings) are sent to the gateway automatically.

- `MOYASAR_SECRET_KEY` — [Moyasar](https://moyasar.com) (used if set). Webhook: `https://<your-site>/api/payments/moyasar/webhook` (set it in Moyasar's dashboard if it asks; the site also passes it on each invoice).
- `TAP_SECRET_KEY` — [Tap](https://www.tap.company). Webhook: `https://<your-site>/api/payments/tap/webhook`.
- `sk_test_…` keys run the gateway's test mode (test cards, no real money); `sk_live_…` keys take real payments.
- With neither key the site keeps its built-in sandbox.
