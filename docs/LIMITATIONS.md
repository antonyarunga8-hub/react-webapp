# Known limits and what the owner must provide

## Decisions only the owner can make

| Decision | Why it matters | Until then |
|---|---|---|
| Hosting and database | Costs money, needs an account | The live site keeps running the old version |
| Market, currency, tax rate | Legal and financial | India and rupees assumed; no tax shown |
| Delivery charges | Old pages contradicted each other | ₹40 a kilo, ₹49 minimum per seller, as the old cart charged |
| Commission | A contract with sellers | None charged |
| Real products and prices | 24 of the 26 old products are placeholders | All stay drafts |
| Payment provider and approval | Real money | Cash on delivery only |
| Holding sellers' money | May need a licence or a partner | Recorded in the ledger, described as not being escrow |
| Claims removed from the site | Must be true and provable | Left out |
| Old catalogue pictures | Rights unknown | Marked for checking |

## Accounts and keys

Payments, email, SMS, WhatsApp, Firebase, Meta, Apple Developer and Google Play. Names of the settings are in [ENVIRONMENT.md](ENVIRONMENT.md); each channel's requirements are in [marketing operations](marketing/OPERATIONS.md).

## Not proven

- **Payment, message and social providers** were tested against local stand-ins, never the real services.
- **The iOS app has never been compiled with Xcode.** Its core logic was compiled and tested on Linux. Expect some fixes in the first build.
- **The Android app** was built and tested without a phone or emulator.
- **The container image, CI file and Vercel settings** were written and not run.
- **No load test, outside security test or screen-reader session** has been done.

## Limits by design, for now

- One currency per shop. Supplier prices are entered in that currency.
- Freight and duty aren't added up when comparing suppliers.
- Couriers aren't connected: staff enter the carrier, number and updates.
- Bank transfers to sellers and suppliers are made by a person and recorded.
- Invoices haven't been reviewed for GST and can't be filed electronically.
- TikTok, YouTube, LinkedIn, X and WhatsApp Channels are posted by hand.
- Search uses PostgreSQL. It copes with thousands of products, not hundreds of thousands.
- Uploaded files live in the database, 8 MB each at most. Move them to object storage if they pass a few gigabytes.
- The web shop is drawn in the browser. Search engines that don't run scripts see only basic page details and the sitemap.
- English only.
- Staff and seller workspaces are on the web. Android has a small order area for sellers.
- `react-scripts` is no longer maintained. Nothing it ships to visitors is known to be vulnerable, but plan to replace it.
