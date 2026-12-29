# Master tracker

The one authoritative record of progress. Update it in the same change as the work.

**Allowed statuses:** Not started, Investigating, In progress, Implemented, Tested, Verified, Awaiting external configuration, Blocked. "Tested" means automated tests ran and passed. "Verified" is kept for things proven in real use, so little has it yet. Parts a module doesn't need say "Not applicable".

Last updated: 29 December 2026

## Summary

| Module | Status | Waiting for |
|---|---|---|
| [Accounts and permissions](#accounts-and-permissions) | Tested | Email provider |
| [Catalogue and search](#catalogue-and-search) | Tested | Real product data and photos |
| [Inventory and warehouses](#inventory-and-warehouses) | Tested | First stock count |
| [Cart and checkout](#cart-and-checkout) | Tested | Delivery and tax decisions |
| [Orders, delivery and returns](#orders-delivery-and-returns) | Tested | Courier account |
| [Payments](#payments) | Awaiting external configuration | Provider account, keys, owner approval |
| [Finance](#finance) | Tested | Accountant, tax rate, commission |
| [Sellers](#sellers) | Tested | Seller agreement |
| [Wholesale](#wholesale) | Tested | Trade price list |
| [Quotes](#quotes) | Tested | Legal advice on holding money |
| [Services and bookings](#services-and-bookings) | Tested | Real services |
| [Procurement and sourcing](#procurement-and-sourcing) | Tested | Real suppliers |
| [CRM and automation](#crm-and-automation) | Tested | None |
| [Support](#support) | Tested | Email provider |
| [Notifications](#notifications) | Awaiting external configuration | Email, SMS, WhatsApp, Firebase accounts |
| [Content and media](#content-and-media) | Tested | Reviewed policies |
| [Marketing department](#marketing-department) | Awaiting external configuration | Channel accounts, approvals, start date |
| [Brand and creative](#brand-and-creative) | Tested | Owner to confirm the brand; photography |
| [Admin workspace](#admin-workspace) | Tested | None |
| [Analytics](#analytics) | Tested | None |
| [Search engines and installable app](#search-engines-and-installable-app) | Tested | Final domain |
| [Security and privacy](#security-and-privacy) | Tested | Privacy adviser, security tester |
| [Android app](#android-app) | Tested | Google Play, Firebase, signing key |
| [iOS app](#ios-app) | Implemented | A Mac, Apple Developer account |
| [Delivery and operations](#delivery-and-operations) | Awaiting external configuration | Hosting, database, push access |

Reports and plans: [inventory](reports/INVENTORY.md) · [audit](reports/AUDIT.md) · [roadmap](ROADMAP.md) · [limits](LIMITATIONS.md) · [test results](TESTING.md)

## Modules

### Accounts and permissions

| | |
|---|---|
| Scope | Sign-up, sign-in, sessions, two-step verification, 25 roles |
| Depends on | None |
| Existed before | Accounts and roles in the browser |
| New | Server accounts, revocable sessions, roles checked on every request |
| Main files | `server/src/modules/auth.js`, `server/src/core/permissions.js`, `src/pages/AuthPages.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | Verification and reset emails need an email provider |
| Tests | security.test.js, flows.spec.js |
| Documents | [AUTH.md](AUTH.md), [SECURITY.md](SECURITY.md) |
| Outstanding | Changing an email address needs staff |
| Needs from outside | Email provider |
| **Status** | **Tested** |

### Catalogue and search

| | |
|---|---|
| Scope | Products, variants, prices, images, reviews, search |
| Depends on | Accounts |
| Existed before | 26 products in a file |
| New | Moderated catalogue, filters, trade prices, reviews from real buyers only |
| Main files | `server/src/modules/catalogue.js`, `server/src/modules/resources-commerce.js`, `src/pages/BrowsePages.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | None |
| Tests | commerce.test.js, pages.spec.js |
| Documents | [API.md](API.md), [SELLER.md](guides/SELLER.md) |
| Outstanding | Old products are drafts until confirmed |
| Needs from outside | Real product data and photos |
| **Status** | **Tested** |

### Inventory and warehouses

| | |
|---|---|
| Scope | Stock, movements, holds, transfers, reorder points |
| Depends on | Catalogue |
| Existed before | A number in a file |
| New | Several warehouses, holds during payment, permanent movement history |
| Main files | `server/src/modules/commerce.js`, `server/src/modules/resources-commerce.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | None |
| Tests | commerce.test.js |
| Documents | [ADMIN.md](guides/ADMIN.md) |
| Outstanding | No barcode scanning |
| Needs from outside | First stock count |
| **Status** | **Tested** |

### Cart and checkout

| | |
|---|---|
| Scope | Guest and account cart, delivery charge, order placing |
| Depends on | Catalogue, inventory |
| Existed before | Browser cart, simulated checkout |
| New | Server-priced, one order per attempt, split by seller |
| Main files | `server/src/modules/commerce.js`, `server/src/modules/shop.js`, `src/pages/CartPage.js`, `src/pages/CheckoutPage.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | None |
| Tests | commerce.test.js, flows.spec.js |
| Documents | [CUSTOMER.md](guides/CUSTOMER.md) |
| Outstanding | Delivery rate needs the owner |
| Needs from outside | Delivery and tax decisions |
| **Status** | **Tested** |

### Orders, delivery and returns

| | |
|---|---|
| Scope | Tracking, cancelling, parcels, returns, exchanges |
| Depends on | Checkout |
| Existed before | Orders in the browser |
| New | Real order life from placing to return, per seller |
| Main files | `server/src/modules/resources-commerce.js`, `server/src/modules/shop.js`, `src/pages/MyOrdersPage.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | Couriers not connected |
| Tests | commerce.test.js, flows.spec.js |
| Documents | [CUSTOMER.md](guides/CUSTOMER.md), [SELLER.md](guides/SELLER.md) |
| Outstanding | Tracking is entered by hand |
| Needs from outside | Courier account |
| **Status** | **Tested** |

### Payments

| | |
|---|---|
| Scope | Razorpay, Stripe, M-Pesa, cash on delivery |
| Depends on | Orders |
| Existed before | None; orders were marked paid without payment |
| New | Signed callbacks, provider checks, retries, one-time use |
| Main files | `server/src/modules/payments.js`, `server/src/integrations/`, `src/pages/PaymentPages.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | Tested against stand-ins only |
| Tests | providers.test.js, commerce.test.js, flows.spec.js |
| Documents | [ENVIRONMENT.md](ENVIRONMENT.md), [RELEASE.md](RELEASE.md) |
| Outstanding | Never run against a real provider |
| Needs from outside | Provider account, keys, owner approval |
| **Status** | **Awaiting external configuration** |

### Finance

| | |
|---|---|
| Scope | Ledger, refunds, settlements, invoices, expenses, supplier bills |
| Depends on | Payments, orders |
| Existed before | None |
| New | Balanced, unchangeable ledger; two-person approvals |
| Main files | `server/src/modules/ledger.js`, `server/src/modules/resources-commerce.js`, `server/src/modules/resources-business.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | Bank transfers are made by hand |
| Tests | commerce.test.js, business.test.js |
| Documents | [FINANCE.md](guides/FINANCE.md) |
| Outstanding | Invoices not reviewed for GST |
| Needs from outside | Accountant, tax rate, commission |
| **Status** | **Tested** |

### Sellers

| | |
|---|---|
| Scope | Applications, approval, own workspace, statements |
| Depends on | Accounts, catalogue |
| Existed before | Invented sellers |
| New | Real applications and an isolated workspace |
| Main files | `server/src/modules/trade.js`, `src/workspace/`, `src/pages/TradePages.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Not applicable |
| Integrations | None |
| Tests | security.test.js, business.test.js, pages.spec.js |
| Documents | [SELLER.md](guides/SELLER.md) |
| Outstanding | iOS has no seller area |
| Needs from outside | Seller agreement |
| **Status** | **Tested** |

### Wholesale

| | |
|---|---|
| Scope | Verified buyers, trade prices, minimums, quantity discounts |
| Depends on | Catalogue, accounts |
| Existed before | A form that sent nothing |
| New | Verification, then server-side trade pricing |
| Main files | `server/src/modules/trade.js`, `server/src/modules/commerce.js`, `src/pages/TradePages.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | None |
| Tests | commerce.test.js, flows.spec.js |
| Documents | [CUSTOMER.md](guides/CUSTOMER.md) |
| Outstanding | No credit terms |
| Needs from outside | Trade price list |
| **Status** | **Tested** |

### Quotes

| | |
|---|---|
| Scope | Requests, invited sellers, quotes, messages, counter-offers, invoices |
| Depends on | Sellers, payments |
| Existed before | A simulation in one browser |
| New | Shared between buyer, sellers and staff, with contact details hidden until acceptance |
| Main files | `server/src/modules/trade.js`, `src/pages/TradePages.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | None |
| Tests | business.test.js, flows.spec.js |
| Documents | [CUSTOMER.md](guides/CUSTOMER.md), [SELLER.md](guides/SELLER.md) |
| Outstanding | Not escrow |
| Needs from outside | Legal advice on holding money |
| **Status** | **Tested** |

### Services and bookings

| | |
|---|---|
| Scope | Listings, hours, time slots, confirmation, messages |
| Depends on | Sellers |
| Existed before | Fixed text and invented goods |
| New | Real availability; a slot can only be booked once |
| Main files | `server/src/modules/trade.js`, `src/pages/ServicesPages.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | None |
| Tests | business.test.js, flows.spec.js |
| Documents | [CUSTOMER.md](guides/CUSTOMER.md), [SELLER.md](guides/SELLER.md) |
| Outstanding | No calendar sync |
| Needs from outside | Real services |
| **Status** | **Tested** |

### Procurement and sourcing

| | |
|---|---|
| Scope | Suppliers, documents, sourcing, quotes, purchase orders, receiving, bills |
| Depends on | Inventory, finance |
| Existed before | A form that sent nothing |
| New | Whole process with approvals; bills checked against goods received |
| Main files | `server/src/modules/resources-business.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | None |
| Tests | business.test.js |
| Documents | [PROCUREMENT.md](guides/PROCUREMENT.md) |
| Outstanding | One currency; freight and duty not added up |
| Needs from outside | Real suppliers |
| **Status** | **Tested** |

### CRM and automation

| | |
|---|---|
| Scope | Contacts, leads, deals, segments, rules, consent |
| Depends on | Accounts |
| Existed before | None |
| New | Leads from every form, pipeline, scoring with reasons, logged automation |
| Main files | `server/src/modules/engage.js`, `server/src/modules/automation.js`, `server/src/modules/segments.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | None |
| Tests | business.test.js |
| Documents | [CRM.md](guides/CRM.md) |
| Outstanding | Duplicate contacts are not merged |
| Needs from outside | None |
| **Status** | **Tested** |

### Support

| | |
|---|---|
| Scope | Tickets, targets, internal notes, ratings |
| Depends on | Accounts, orders |
| Existed before | Chat link only |
| New | Tickets shared by customer and staff, with escalation |
| Main files | `server/src/modules/engage.js`, `src/pages/AccountPages.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | Email replies need an email provider |
| Tests | business.test.js, flows.spec.js |
| Documents | [SUPPORT.md](guides/SUPPORT.md) |
| Outstanding | No attachments; replies by email are not read in |
| Needs from outside | Email provider |
| **Status** | **Tested** |

### Notifications

| | |
|---|---|
| Scope | In-app, email, SMS, WhatsApp, phone |
| Depends on | Accounts |
| Existed before | A toast in the browser |
| New | In-app works; the rest wait visibly until connected |
| Main files | `server/src/modules/messaging.js`, `server/src/core/events.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | Tested against stand-ins only |
| Tests | providers.test.js, apps.test.js |
| Documents | [ENVIRONMENT.md](ENVIRONMENT.md) |
| Outstanding | iOS push is only prepared |
| Needs from outside | Email, SMS, WhatsApp, Firebase accounts |
| **Status** | **Awaiting external configuration** |

### Content and media

| | |
|---|---|
| Scope | Pages, blog, help, policies, banners, files |
| Depends on | Accounts |
| Existed before | Fixed text |
| New | Versions, approval, scheduling, roll back, rights and origin of pictures |
| Main files | `server/src/modules/engage.js`, `server/src/modules/catalogue.js`, `src/pages/ContentPages.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | None |
| Tests | business.test.js, flows.spec.js |
| Documents | [CMS.md](guides/CMS.md) |
| Outstanding | Text formatting is simple |
| Needs from outside | Reviewed policies |
| **Status** | **Tested** |

### Marketing department

| | |
|---|---|
| Scope | Roles, campaigns, calendar, approvals, email, results |
| Depends on | Content, CRM |
| Existed before | None |
| New | Workspace, 102-item 90-day plan, honest publishing states |
| Main files | `server/src/modules/automation.js`, `server/data/marketing-calendar.js`, `server/scripts/import-calendar.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | Facebook and Instagram built, not connected; others by hand |
| Tests | business.test.js, calendar.test.js, providers.test.js |
| Documents | [marketing/OPERATIONS.md](marketing/OPERATIONS.md), [marketing/STRATEGY.md](marketing/STRATEGY.md) |
| Outstanding | Bracketed text needs real facts |
| Needs from outside | Channel accounts, approvals, start date |
| **Status** | **Awaiting external configuration** |

### Brand and creative

| | |
|---|---|
| Scope | Guidelines, 23 templates, studio, briefs |
| Depends on | Content |
| Existed before | Theme pictures and other firms' adverts |
| New | Editable templates in all main sizes, export to PNG and SVG |
| Main files | `src/marketing/templates.js`, `src/workspace/Studio.js`, `public/marketing/templates/` |
| Backend / database | Not applicable / Not applicable |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | None |
| Tests | web.test.js, flows.spec.js |
| Documents | [marketing/BRAND.md](marketing/BRAND.md), [marketing/CREATIVE.md](marketing/CREATIVE.md) |
| Outstanding | Real photos needed |
| Needs from outside | Owner to confirm the brand; photography |
| **Status** | **Tested** |

### Admin workspace

| | |
|---|---|
| Scope | Every business record, approvals, settings, audit |
| Depends on | All |
| Existed before | One page anyone could open |
| New | 61 kinds of record, shown by permission, with search, export and history |
| Main files | `src/workspace/`, `server/src/core/resources.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | None |
| Tests | security.test.js, pages.spec.js |
| Documents | [ADMIN.md](guides/ADMIN.md) |
| Outstanding | No bulk editing |
| Needs from outside | None |
| **Status** | **Tested** |

### Analytics

| | |
|---|---|
| Scope | Sales, stock, sellers, customers, marketing, finance, support |
| Depends on | All |
| Existed before | Invented numbers |
| New | Recorded data only; each number explains itself |
| Main files | `server/src/modules/analytics.js`, `src/workspace/Chart.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | None |
| Tests | business.test.js |
| Documents | [ADMIN.md](guides/ADMIN.md) |
| Outstanding | No scheduled reports |
| Needs from outside | None |
| **Status** | **Tested** |

### Search engines and installable app

| | |
|---|---|
| Scope | Titles, sitemap, product data, offline page |
| Depends on | Catalogue, content |
| Existed before | One title for every page |
| New | Per-page titles, sitemap, structured data, honest offline page |
| Main files | `public/`, `src/lib/useApi.js`, `server/src/app.js` |
| Backend / database | Tested / Not applicable |
| Web / Android / iOS | Tested / Not applicable / Not applicable |
| Integrations | None |
| Tests | pages.spec.js |
| Documents | [WEB.md](WEB.md) |
| Outstanding | Pages are drawn in the browser |
| Needs from outside | Final domain |
| **Status** | **Tested** |

### Security and privacy

| | |
|---|---|
| Scope | Protection, consent, data export and deletion, audit |
| Depends on | All |
| Existed before | See the audit report |
| New | See SECURITY.md |
| Main files | `server/src/core/`, `server/src/app.js` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Tested / Tested / Implemented |
| Integrations | None |
| Tests | security.test.js |
| Documents | [SECURITY.md](SECURITY.md), [reports/AUDIT.md](reports/AUDIT.md) |
| Outstanding | No outside security test; policies not reviewed |
| Needs from outside | Privacy adviser, security tester |
| **Status** | **Tested** |

### Android app

| | |
|---|---|
| Scope | Native customer app |
| Depends on | Shared API |
| Existed before | None |
| New | Kotlin and Compose app for shopping, orders, quotes, bookings and support, with a small order area for sellers |
| Main files | `android/` |
| Backend / database | Not applicable / Not applicable |
| Web / Android / iOS | Not applicable / Tested / Not applicable |
| Integrations | Same API as the web |
| Tests | android/app/src/test, 81 passed, 1 live test run separately |
| Documents | [android/README.md](../android/README.md) |
| Outstanding | Never run on a phone or emulator |
| Needs from outside | Google Play, Firebase, signing key |
| **Status** | **Tested** |

### iOS app

| | |
|---|---|
| Scope | Native customer app |
| Depends on | Shared API |
| Existed before | None |
| New | SwiftUI app for shopping, orders, quotes, bookings and support |
| Main files | `ios/` |
| Backend / database | Not applicable / Not applicable |
| Web / Android / iOS | Not applicable / Not applicable / Implemented |
| Integrations | Same API as the web; core tested against a running server |
| Tests | ios/ApseCore/Tests, 86 passed on Linux |
| Documents | [ios/README.md](../ios/README.md) |
| Outstanding | Never compiled with Xcode; icon is low resolution |
| Needs from outside | A Mac, Apple Developer account |
| **Status** | **Implemented** |

### Delivery and operations

| | |
|---|---|
| Scope | CI, container, backup, health, configuration |
| Depends on | All |
| Existed before | A script that pushes to the live branch |
| New | Checks on every pull request, one image, verified backups, health pages |
| Main files | `.github/workflows/ci.yml`, `Dockerfile`, `vercel.json`, `server/scripts/` |
| Backend / database | Tested / Tested |
| Web / Android / iOS | Implemented / Implemented / Implemented |
| Integrations | CI and image not run yet |
| Tests | Production-mode run and backup with restore, by hand |
| Documents | [DEPLOYMENT.md](DEPLOYMENT.md), [BACKUP.md](BACKUP.md), [RELEASE.md](RELEASE.md) |
| Outstanding | No load test; build tool unmaintained |
| Needs from outside | Hosting, database, push access |
| **Status** | **Awaiting external configuration** |
