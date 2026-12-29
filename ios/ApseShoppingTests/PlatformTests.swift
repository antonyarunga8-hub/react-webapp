import ApseCore
import Security
import XCTest
@testable import ApseShopping

/// The parts that only exist on a device or simulator. Everything else is tested in ApseCore.
final class PlatformTests: XCTestCase {
    func testKeychainStoresReplacesAndClears() throws {
        let store = KeychainTokenStore(service: "ApseShoppingTests.\(UUID().uuidString)")
        defer { store.clear() }
        XCTAssertNil(store.token())
        do { try store.save("first") } catch let failure as KeychainTokenStore.Failure where failure.status == errSecMissingEntitlement {
            throw XCTSkip("The Keychain needs a signed test host. Use CODE_SIGN_IDENTITY=- instead of CODE_SIGNING_ALLOWED=NO.")
        }
        try store.save("second")
        XCTAssertEqual(store.token(), "second")
        store.clear()
        XCTAssertNil(store.token())
    }

    @MainActor func testBuildIsConfigured() throws {
        let configuration = try Launch.configuration()
        XCTAssertFalse(configuration.linkHosts.isEmpty)
    }

    @MainActor func testPushSaysWhenItIsNotConfigured() async {
        let push = PushRegistrar()
        await push.sync(isSignedIn: true)
        XCTAssertEqual(push.state, .notConfigured)
    }

    @MainActor func testLinksOpenTheRightTab() {
        let navigator = Navigator()
        navigator.follow(DeepLink.order("abc"))
        XCTAssertEqual(navigator.tab, .account)
        XCTAssertEqual(navigator.paths[.account], [.orders, .order("abc")])
    }
}
