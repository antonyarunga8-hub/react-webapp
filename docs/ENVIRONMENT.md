# Environment variables

Set these on the server. The web shop needs none when it shares an address with the API.

| Variable | Needed | What it does |
|---|---|---|
| `DATABASE_URL` | **Required** | PostgreSQL address. `DATABASE_SSL=true` if the host needs it |
| `PUBLIC_URL` | **Required** in production | The shop's address, used in emails and payment returns |
| `WEB_ORIGINS` | **Required** in production | Addresses allowed to change things with a sign-in cookie, separated by commas |
| `DATA_ENCRYPTION_KEY` | **Required** in production | 64 hex characters. Protects two-step secrets. Back it up separately |
| `NODE_ENV` | Set to `production` when live | Secure cookies, no test payments, staff must use two-step verification |
| `API_PUBLIC_URL` | If the API has its own address | Used for provider callbacks |
| `TRUST_PROXY` | Usually 1 | Number of proxies in front, so visitor addresses are right |
| `PORT`, `DB_POOL`, `LOG_LEVEL` | Optional | 4000, pool size, log detail |
| `MARKET_TIME_ZONE` | Optional | Booking and calendar times. `Asia/Kolkata` |
| `MIGRATE_ON_START`, `WORKER` | Optional | `false` turns off migrations at start, or the background worker |
| `REQUIRE_STAFF_MFA` | Optional | On in production |
| `BACKUP_DIR`, `BACKUP_KEEP`, `RESTORE_ADMIN_URL` | Optional | Where backups go, how many to keep, and a connection that may create the scratch database |

## Payments

| Provider | Variables | Callback address to give the provider |
|---|---|---|
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | `/api/v1/webhooks/razorpay` |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | `/api/v1/webhooks/stripe` |
| M-Pesa | `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_CALLBACK_TOKEN` | set automatically |

Start with test keys. Live keys are refused until `PAYMENTS_LIVE_APPROVED=true`, which only the owner should set. `SANDBOX_PAYMENT_SECRET` turns on simulated payments and is ignored in production.

## Messages and publishing

| Channel | Variables |
|---|---|
| Email | `SMTP_URL`, `EMAIL_FROM` |
| SMS (Twilio) | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` |
| WhatsApp Business | `WHATSAPP_PHONE_ID`, `WHATSAPP_TOKEN`, `WHATSAPP_TEMPLATE`, `WHATSAPP_TEMPLATE_LANG` |
| Phone notifications | `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY` |
| Facebook and Instagram posts | `META_PAGE_ID`, `META_PAGE_TOKEN`, `META_IG_USER_ID` |

Until a channel is set up, its messages wait and are shown as waiting. They can be sent afterwards from Platform, Message log.

## App links

`APPLE_APP_ID` (team ID, a dot, then the bundle ID), `ANDROID_APP_ID`, and `ANDROID_CERT_SHA256` (separate several with commas). The server then serves the files that let links open the apps. On Vercel, add rewrites for `/.well-known/*` to the API.

Variables ending `_API_BASE`, `META_GRAPH_*` and `WHATSAPP_API_VERSION` exist for tests and version changes. `TEST_*` and `FORCE` are for tests and setup scripts.
