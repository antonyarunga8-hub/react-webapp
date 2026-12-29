# ApseShopping for Android

A native Kotlin app for customers, with a small order area for sellers. It uses the same API as the website
(`docs/API.md` in the repository root). There are no WebViews: the only web pages it opens are ones other companies host
(payment pages, parcel tracking), and those open in the browser.

## Setup

You need JDK 17 or later and the Android SDK with platform 35. Open this folder in Android Studio, or:

```sh
echo "sdk.dir=/path/to/android-sdk" > local.properties
./gradlew assembleDebug
adb install app/build/outputs/apk/debug/app-debug.apk
```

The debug app calls `http://10.0.2.2:4000/api/v1/`, which is port 4000 of your computer as seen from the emulator.
For a phone on a cable, run `adb reverse tcp:4000 tcp:4000` and build with
`-PAPSE_DEBUG_API_URL=http://localhost:4000/api/v1/`.

The server's test payment page lives at `http://localhost:4000/payment/sandbox/…`. To open it from an emulator, run
`adb reverse tcp:4000 tcp:4000` there too.

## Configuration

Set these with `-PNAME=value` or in `~/.gradle/gradle.properties`.

| Property | Used by | Default |
| --- | --- | --- |
| `APSE_API_URL` | release | None. The release build stops with a message if it is missing or not `https://`. |
| `APSE_DEBUG_API_URL` | debug | `http://10.0.2.2:4000/api/v1/` |
| `APSE_APP_LINK_HOST` | both | `apseshopping-react.vercel.app` |

Currency, language, payment methods and the return period are never set in the app. They come from `GET /config`.

Plain `http` works only in debug builds, and only to `10.0.2.2`, `localhost` and `127.0.0.1`.

## Architecture

Screens (Compose) read state from a ViewModel, which calls a repository, which uses the API, the cache or both.

```
core/        money, dates, errors, deep links, connectivity
data/api/    Retrofit interface, models, sign-in and error handling for requests
data/local/  Room: saved responses and the guest cart
data/session/ the encrypted sign-in token
data/repo/   one repository per area
domain/      CheckoutAttempts (order keys) and PaymentPoller (payment state)
push/        push registration, with or without Firebase
ui/          one folder per feature, shared parts in ui/components, routes in ui/nav
```

`AppContainer` creates the long-lived objects by hand; there is no injection framework.

Behaviour worth knowing before you change it:

- **Orders are placed once.** `CheckoutAttempts` saves an `Idempotency-Key` before the first request and reuses it until the
  server gives a final answer, even if the app is closed in between. A changed cart gets a new key.
- **Returning from a payment page proves nothing.** `PaymentPoller` asks `GET /payments/:id` and shows success only when the server
  says `succeeded`. After about five minutes it says the payment is undecided and offers another check.
- **The server prices everything.** The cart screen shows the `problems` from the server's quote and blocks checkout until they are
  fixed.
- **Guest cart.** It is kept in Room, sent to `/cart/merge` after sign-in, and deleted only once the server accepts it.
- **Offline.** Reads try the network first and fall back to the saved copy with a visible notice. Anything that buys or changes
  something needs a connection. Saved personal data is stored per user and deleted at sign-out.
- **Sign-in.** The token is encrypted with an AES-GCM key held in the Android Keystore and left out of backups. A `401` for the
  current token clears the session and opens sign-in. The token is sent only to the API's own address.

## Testing

```sh
./gradlew testDebugUnitTest lintDebug
```

The tests run on the JVM with Robolectric, so no device is needed. They use MockWebServer and the JSON in
`app/src/test/resources/fixtures`, captured from a real local server with its fixture accounts. `ScreensTest` draws every screen in
light, dark and double-size text and checks touch sizes and spoken names.

- `-PscreenshotDir=/some/folder` also saves a picture of every screen.
- `-PliveApiUrl=http://localhost:4000/api/v1/` runs `LiveSmokeTest` against a running server. It signs in as
  `buyer@fixtures.test` and **places one cash on delivery order**, so use it only on a test server. It is skipped otherwise.

## Release and signing

Signing values are read only from the environment. Without them the build works but the APK is unsigned.

```sh
export APSE_KEYSTORE_FILE=/secure/apse.jks
export APSE_KEYSTORE_PASSWORD=…
export APSE_KEY_ALIAS=…
export APSE_KEY_PASSWORD=…
./gradlew bundleRelease -PAPSE_API_URL=https://api.example.com/api/v1/
```

Raise `versionCode` in `app/build.gradle.kts` for every upload. Room exports its schema to `app/schemas`; when a table changes,
raise the database version and add a migration.

## Push notifications

**Push is not set up.** It needs a Firebase project, which only the owner can create. Until then the app builds normally, the
in-app notification list works, and the settings screen says push is not set up in this version.

To turn it on:

1. Create a Firebase project with Android apps for `com.apseshopping.app` and `com.apseshopping.app.debug`.
2. Put `google-services.json` in `android/app/`. It is ignored by git. The build finds it and adds Firebase by itself.
3. Give the server `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY` so that it can send.

The app then sends its token to `POST /me/devices` after sign-in, retrying with WorkManager. The server puts a
site path such as `/my-orders?order=…` in the message's `link` data field, and tapping the notification opens that screen. At sign-out
the app calls `DELETE /me/devices` and deletes its Firebase token; ending the session on the server stops push for it as well.

## App Links

These open in the app: `/product-info/:id`, `/category/:slug`, `/my-orders` and `/payment/return/:id` on the App Link host, and the same
paths with `apse://`, for example `apse://product-info/canon-r100`.

Android opens the `https` ones without asking only if the site serves this file at
`https://<host>/.well-known/assetlinks.json`. The API server produces it when `ANDROID_APP_ID` (`com.apseshopping.app`) and
`ANDROID_CERT_SHA256` are set. If the website is on another host, such as Vercel, that host must pass `/.well-known/*` on to the API
(see `docs/ENVIRONMENT.md`). The result should look like this:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.apseshopping.app",
      "sha256_cert_fingerprints": ["<SHA-256 OF THE SIGNING CERTIFICATE>"]
    }
  }
]
```

With Play App Signing, use the fingerprint from Play Console (Setup, App signing), not the one of your upload key. Without the rewrite the
website answers with `index.html`, so check that the address really returns JSON.

A payment started in the app returns to `/payment/return/:id?app=1`, and that page sends the person back with
`apse://payment/return/:id`, so this step works even before the file is in place. To test on a device:
`adb shell pm get-app-links com.apseshopping.app`.

## Known limits

- It has not been run on a phone or emulator yet. Keystore encryption, Custom Tabs, App Link verification and TalkBack need a check on
  a real device before release.
- Text is English only and written in the screens, not in string resources.
- Confirming an email address and choosing a new password happen on the website, through the link in the email.
- An account with two-step sign-in can sign in, but it is set up on the website.
- Sellers can list orders and mark them packed, shipped or delivered. Everything else for sellers is on the website.
- Files cannot be attached to messages, reviews or return requests.
- The app sends no analytics.
