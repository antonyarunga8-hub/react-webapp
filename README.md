# ApseShopping

Retail, wholesale, services, quotations and trade in one platform: a web shop with staff and seller workspaces, native Android and iOS apps, and one shared API on PostgreSQL.

**Where things stand:** see the [master tracker](docs/TRACKER.md). The code runs end to end on a local machine. It is not live: the [live site](https://apseshopping-react.vercel.app) still runs the old version until the owner chooses hosting and merges this work.

| Folder | What it is |
|---|---|
| `src/`, `public/` | Web shop and workspaces (React 18, Create React App) |
| `server/` | API, background jobs, database migrations (Node 22, Express 5, PostgreSQL 16) |
| `android/` | Native Android app (Kotlin, Jetpack Compose) |
| `ios/` | Native iOS app (Swift, SwiftUI) |
| `e2e/` | Browser tests of the shop, API and database together |
| `docs/` | Everything else |

## Run it on your computer

You need Node 22 and PostgreSQL 16. Create an empty database whose name contains `dev`, then:

```bash
npm ci && npm ci --prefix server
```
```bash
export DATABASE_URL=postgres://apse:apse@localhost:5432/apse_dev SANDBOX_PAYMENT_SECRET=dev-secret
```
```bash
npm --prefix server run dev:fixtures
```
```bash
npm --prefix server run dev
```
```bash
npm start
```

The shop opens on http://localhost:3000. The fixtures command prints test sign-ins; it refuses to run on a production database.

## Documentation

**Start here:** [Tracker](docs/TRACKER.md) · [Product requirements](docs/PRODUCT.md) · [Architecture](docs/ARCHITECTURE.md) · [Known limits and what the owner must provide](docs/LIMITATIONS.md)

**Reports on the original site:** [Repository inventory and gaps](docs/reports/INVENTORY.md) · [Security and data integrity](docs/reports/AUDIT.md)

**Building:** [API](docs/API.md) · [Database](docs/DATABASE.md) · [Sign-in and permissions](docs/AUTH.md) · [Web](docs/WEB.md) · [Android](android/README.md) · [iOS](ios/README.md) · [Testing](docs/TESTING.md)

**Running:** [Deployment](docs/DEPLOYMENT.md) · [Environment variables](docs/ENVIRONMENT.md) · [Security](docs/SECURITY.md) · [Backup and recovery](docs/BACKUP.md) · [Release checklist](docs/RELEASE.md)

**Using:** [Customers](docs/guides/CUSTOMER.md) · [Sellers](docs/guides/SELLER.md) · [Administrators](docs/guides/ADMIN.md) · [Finance](docs/guides/FINANCE.md) · [Procurement](docs/guides/PROCUREMENT.md) · [CRM](docs/guides/CRM.md) · [Support](docs/guides/SUPPORT.md) · [Pages and content](docs/guides/CMS.md)

**Marketing:** [Operations](docs/marketing/OPERATIONS.md) · [90-day strategy](docs/marketing/STRATEGY.md) · [Content calendar (CSV)](docs/marketing/content-calendar.csv) · [Brand](docs/marketing/BRAND.md) · [Creative templates](docs/marketing/CREATIVE.md)
