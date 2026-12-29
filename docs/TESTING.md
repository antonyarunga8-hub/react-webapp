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

RESULTS
