# Testing

| Suite | Command | Needs |
|---|---|---|
| Server: rules, money, permissions, providers | `npm --prefix server test` | PostgreSQL, `TEST_DATABASE_URL` pointing at a database it may connect to; each file creates and drops its own |
| Web units | `npm test` | nothing |
| Browser, whole system | `npm run build`, then `npm test` in `e2e/` | PostgreSQL, `E2E_DATABASE_URL` with `e2e` in the database name |
| Android | `./gradlew testDebugUnitTest lintDebug assembleDebug` in `android/` | Android SDK |
| iOS logic | `swift test` in `ios/ApseCore` | Swift 6, Linux or Mac |
| iOS app | commands in `.github/workflows/ci.yml` | a Mac with Xcode 16 |

`.github/workflows/ci.yml` runs all of them on every pull request.

**Rules.** Tests build their own data and never touch a real database: the scripts refuse names that don't contain `dev`, `test` or `e2e`. Payment providers are tested against local stand-ins, which proves our side of the conversation, not the provider's. Run each provider's own test mode before going live.

## Results, 29 December 2026

Run on Linux with Node 22 and PostgreSQL 16.

| Suite | Result |
|---|---|
| Server | 51 passed, 0 failed |
| Web units | 7 passed, 0 failed |
| Browser | 19 passed, 0 failed |
| Android | 81 passed, 0 failed, 1 skipped (the live test, run separately against a local server and passed). Lint: 0 errors, 3 style warnings. Never run on a device |
| iOS core package | 86 passed, 0 failed. The app itself has not been compiled |
| Production mode | Started by hand: refuses to start without its settings, staff blocked until two-step verification is on, test payments off, no sample data |
| Backup and restore | Run by hand on a development database: row counts matched |
| `npm audit --omit=dev` | 0 known vulnerabilities, shop and server |

**What the browser tests cover:** a guest cart kept through sign-up; cash order from checkout to delivery and return; online payment that fails, then succeeds; a quote from request to confirmed delivery; a booking; a trade account; publishing a page; a support ticket; a designer using a template; access that browser storage can't grant; the shop without a server. Every page for guests, buyers, staff and sellers is also opened at phone and desktop width and checked for errors, sideways scrolling and WCAG 2.1 A and AA problems that a tool can find.

**Problems the tests found, now fixed:** contact details left blank after a reload; report buttons announced wrongly to screen readers; long template headlines running over the logo; settings and tagged orders rejected after a validation upgrade.

**Not run:** CI on GitHub, the container build, the iOS app, any phone or emulator, real providers, load, and an outside security test.
