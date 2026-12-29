# Deployment

Nothing here has been set up yet: hosting costs money and the accounts are the owner's. The container image definition hasn't been built, because the machine used for this work has no Docker; the same steps were run by hand in production mode and worked.

## What you need

1. A host that runs a container, or Node 22, all the time. The background worker lives in the same process, so a host that sleeps when idle will delay emails and scheduled posts.
2. PostgreSQL 16 with automatic backups.
3. The settings marked **required** in [ENVIRONMENT.md](ENVIRONMENT.md).

## Option A: one address for everything (simplest)

Build the `Dockerfile` and run it. It serves the shop and the API together. Point the domain at it, set `PUBLIC_URL` and `WEB_ORIGINS` to that address, and set `TRUST_PROXY` to the number of proxies in front (usually 1).

## Option B: keep the shop on Vercel

Run the same image elsewhere for the API, then add this as the **first** rewrite in `vercel.json`, with your API's address:

```json
{ "source": "/api/:path*", "destination": "https://YOUR-API-HOST/api/:path*" }
```

Set `PUBLIC_URL` and `WEB_ORIGINS` to the shop's address, and `API_PUBLIC_URL` to the API's. Visitors still see one address, so sign-in works.

## First start

1. Set the environment variables. The server lists anything missing and stops.
2. Start it. Migrations run on their own (`MIGRATE_ON_START=false` turns that off; then run `npm --prefix server run migrate`).
3. Create the first administrator ([AUTH.md](AUTH.md)). Sign in and turn on two-step verification.
4. Bring in the old catalogue as drafts: `npm --prefix server run catalogue:import`. Approve the ApseShopping seller, check each price, count stock, publish what is real.
5. Fill in Settings: tax rate, delivery charges, commission, contact details.
6. Load the marketing plan: `npm --prefix server run marketing:import -- --start 2027-02-01`.
7. Work through [RELEASE.md](RELEASE.md).

## Updating

Take a backup, deploy, watch `/readyz` and System health. Migrations only add or change forward. To go back, redeploy the last image; if a migration changed data, restore the backup ([BACKUP.md](BACKUP.md)).

**Watch out:** `deploy.sh` in this repository commits everything and pushes straight to `main`, which publishes it. Prefer pull requests, so the checks run first.
