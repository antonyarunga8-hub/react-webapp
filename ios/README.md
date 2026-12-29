# ApseShopping for iOS

A native SwiftUI app for customers, with a small area for sellers who pack and ship orders. It uses the same server as the website.

**Status:** `ApseCore` (all logic) is compiled and tested on Linux. The app target was written without access to a Mac: its files are syntax-checked, but it has not been built with Xcode or run on a device. Expect to fix a few compiler messages on the first build.

## Set up

You need a Mac with Xcode 16 or later and [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`).

```sh
cd ios
xcodegen generate
open ApseShopping.xcodeproj
```

Debug builds use `http://localhost:4000/api/v1`, so start the server on the same Mac and run in the simulator. A real phone needs a server with an https address, set as `APSE_API_URL` in `Config/Local.xcconfig`: plain http is only accepted for this machine.

## Structure

| Folder | Contents |
| --- | --- |
| `ApseCore/` | Swift package without UI: models, networking, session, cart, payments, offline cache, links, view models |
| `ApseShopping/App` | Entry point, tabs, routes |
| `ApseShopping/Platform` | Keychain, push registration, payment page |
| `ApseShopping/Design` | Colours and shared views |
| `ApseShopping/Features` | One folder per area; views only |
| `ApseShoppingTests/` | Tests that need a simulator |

Rules the code follows:

- Money is whole minor units. Currency, locale, tax and payment methods come from `GET /config`.
- The server prices every cart and order. The app never adds up a total itself.
- One checkout attempt has one `Idempotency-Key`, reused when it is retried, so a lost answer cannot create two orders.
- Closing the payment page proves nothing. The app asks `GET /payments/:id` until the server gives a final answer, and says "not confirmed yet" when there is none.
- The session token is in the Keychain (this device only, after first unlock). A 401 or signing out removes it along with the account's saved data.
- Saved pages can be read offline with a notice. Buying needs a connection.

## Configuration

Settings are in `Config/*.xcconfig`. Put your own in `Config/Local.xcconfig`, which is not committed. Write `//` as `/$()/`, because `//` starts a comment.

| Setting | Meaning |
| --- | --- |
| `APSE_API_URL` | API address, including `/api/v1`. Required for Release and must be https |
| `APSE_LINK_HOST` | Website host for universal links |
| `APSE_WEB_URL` | Website address, used for images and shared links |
| `APSE_BUNDLE_ID` | Placeholder `com.apseshopping.app`; use your own |
| `DEVELOPMENT_TEAM` | Your Apple team; only in `Local.xcconfig` |

A Release build without `APSE_API_URL` stops with an error. If a wrong value still gets through, the app opens on a screen that names the setting.

## Tests

```sh
swift test --package-path ApseCore             # Mac or Linux
python3 scripts/check_app_target.py            # syntax, property lists, assets; does not compile the app

# Also places and cancels real orders on a development server with the fixture accounts:
APSE_LIVE_API_URL=http://localhost:4000/api/v1 swift test --package-path ApseCore --filter LiveSmokeTests

# Mac only:
xcodebuild test -project ApseShopping.xcodeproj -scheme ApseShopping \
  -destination 'platform=iOS Simulator,name=iPhone 16' CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO
```

`scripts/capture_fixtures.py` records the JSON used by the tests again. It only talks to localhost.

## Release and signing

1. Join the Apple Developer Program and register your bundle id with the Associated Domains capability.
2. In `Config/Local.xcconfig` set `APSE_BUNDLE_ID`, `DEVELOPMENT_TEAM` and `APSE_API_URL`.
3. Replace `AppIcon`. The current one was enlarged from the small website logo and looks soft.
4. Raise `CURRENT_PROJECT_VERSION`, then archive in Xcode.
5. Fill in the App Store privacy answers to match `PrivacyInfo.xcprivacy`. Update both if you add an SDK.

## Universal links

`apse://` links work without setup. Links to the website open the app only once the website serves this file at `https://<APSE_LINK_HOST>/.well-known/apple-app-site-association`, as `application/json`, without a redirect:

```json
{
  "applinks": {
    "details": [{
      "appIDs": ["<TEAM_ID>.<BUNDLE_ID>"],
      "components": [
        { "/": "/product-info/*" },
        { "/": "/category/*" },
        { "/": "/my-orders" },
        { "/": "/payment/return/*" }
      ]
    }]
  }
}
```

The file name has no extension, so set its content type in `vercel.json` under `headers`. After deploying, check that the address returns the JSON and not the website's `index.html`.

After paying, the provider sends the customer to `/payment/return/:id?app=1` on the website. That page tells them to return to the app. For the payment sheet to close by itself, the page also has to redirect to `apse://payment/return/:id`. Until then the customer closes the sheet, and the app checks the payment either way.

## Push notifications

Not working yet: the app reports "not available in this version" and never asks for permission. The server sends through Firebase Cloud Messaging, so an Apple device token alone is not enough. To turn it on:

1. Create a Firebase project, add the iOS app and upload an APNs key from your Apple account.
2. Set `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY` on the server.
3. Add the Firebase Messaging package and the `aps-environment` entitlement to `project.yml` and the entitlements file.
4. Write a `PushTokenProvider` that exchanges the Apple token for a Firebase token, and pass it to `PushRegistrar` in `AppDelegate`.
5. Update the privacy manifest for Firebase.

The server cannot yet forget a device or put a link in a notification, so the app stops delivery itself on sign-out and opens the orders list when a notification is tapped.

## Known limits

- Two-step sign-in works, but it has to be set up on the website.
- Sellers can fulfil orders here. Products, quotations and payouts are managed on the website.
- The development sandbox payment page needs a sign-in on the website inside the payment sheet.
- Signing out while offline clears the phone, but the server's session stays until it expires or is ended from another device.
- Texts are in English only.
