# Architecture

```
 Web shop + workspaces     Android app        iOS app
 (React, cookie)           (Kotlin, token)    (Swift, token)
          \                    |                 /
           +------------- /api/v1 --------------+
                              |
        Node 22 + Express 5 (one process: API and job worker)
                              |
                      PostgreSQL 16
              (records, files, job queue, ledger)
                              |
   Outside services, each optional: payments, email, SMS,
   WhatsApp, push, Meta publishing
```

## Decisions

| Decision | Why |
|---|---|
| Keep React and Create React App | It works, and the brief says not to migrate frameworks blindly. The README's claim of Vite was wrong. |
| Add one backend rather than many services | One small team and one shop. A single process and a single database are cheaper to run and easier to restore. |
| PostgreSQL also holds jobs and uploaded files | One thing to back up. Move files to object storage if the media library passes a few gigabytes. |
| Same address for site and API | The sign-in cookie can be `HttpOnly` and `SameSite=Lax`, and no cross-site access is needed. |
| Money as whole minor units (paise) | No rounding drift. |
| Workspaces built from the server's own description | `/admin/meta` and `/vendor/meta` list the sections, fields and actions a person may use. A new resource appears in the workspace without new screens, and what is shown can't drift from what is allowed. |
| Native apps, no web views | Required by the brief. A payment page opens in the system browser, as providers require. |

## Server layout

| Path | Holds |
|---|---|
| `src/core` | configuration, database, routing and validation, permissions, events, resource engine |
| `src/modules` | one file for each business area |
| `src/integrations` | payment providers |
| `migrations` | numbered SQL files, applied in order at start |

**Resources.** `defineResource` declares a table's fields, permissions, filters and actions once. The engine provides list, search, filter, export, create, update and workflow actions, checks permission and ownership on each, and writes the audit log.

**Events and jobs.** A change records an event in the same transaction. The worker turns events into notifications, automation and messages, retries failures with backoff, and gives up visibly. Nothing is sent if the change is rolled back.

## How modules depend on each other

```
identity ── catalogue ── inventory ── cart ── checkout ── payments ── ledger ── settlements
    |            |            |                   |           |
    |            |       procurement          fulfilment ── returns ── refunds
    |            |
    |            +── RFQs ── quotations ── invoices ── payments
    |            +── services ── bookings ── invoices
    +── CRM ── segments ── automation ── email campaigns
    +── support tickets ── (orders)
    +── content ── media ── marketing calendar
 analytics reads from all of them and writes to none
```

## Cross-platform

| Concern | Web | Android | iOS |
|---|---|---|---|
| Sign-in | HttpOnly cookie | token encrypted by the Android Keystore | token in the Keychain |
| Guest basket | ids and quantities in the browser | on the device | on the device |
| Offline | honest offline page | cached reading | cached reading |
| Payment | redirect | Custom Tab, then ask the server | browser sheet, then ask the server |
| Links | routes | App Links and `apse://` | Universal Links and `apse://` |
| Workspaces | full | seller and staff use the web | seller and staff use the web |

All three use the same endpoints in [API.md](API.md), the same error codes, and the same rule: after any payment page closes, ask the server what happened.
