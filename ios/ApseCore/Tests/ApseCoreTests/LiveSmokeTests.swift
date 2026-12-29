import Foundation
import Testing
@testable import ApseCore

/// Runs against a real development server when APSE_LIVE_API_URL is set:
///     APSE_LIVE_API_URL=http://localhost:4000/api/v1 swift test --filter LiveSmokeTests
/// It signs in with the fixture buyer and places one cash-on-delivery order.
private let liveURL = ProcessInfo.processInfo.environment["APSE_LIVE_API_URL"].flatMap(URL.init(string:))

@MainActor @Suite(.enabled(if: liveURL != nil), .serialized) struct LiveSmokeTests {
    @Test func signInBrowseBuyAndReadTheOrder() async throws {
        let api = try #require(liveURL)
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("apse-live-\(UUID().uuidString)")
        let configuration = try AppConfiguration(values: ["APSE_API_URL": api.absoluteString, "APSE_WEB_URL": "http://localhost:4000"], allowsLocalHTTP: true)
        let tokens = MemoryTokenStore()
        let app = AppModel(configuration: configuration, transport: URLSessionTransport(), tokens: tokens, storage: folder)
        await app.start()
        let config = try #require(app.config.value)

        // Browse as a guest and fill a guest cart.
        let list = ProductListViewModel(catalogue: app.services.catalogue, query: ProductQuery(sort: .priceAscending))
        await list.load(channel: .retail)
        let card = try #require(list.items.first { $0.available > 1 })
        let detail = ProductDetailViewModel(slug: card.slug, catalogue: app.services.catalogue)
        await detail.load(channel: .retail)
        let variant = try #require(detail.variant)
        #expect(await app.cart.add(variant.id))
        #expect(app.cart.quote?.lines.first?.variantId == variant.id)

        // Sign in; the guest cart becomes the account's cart.
        try await app.session.signIn(email: "buyer@fixtures.test", password: "fixture password 1")
        #expect(app.cart.guestItems.isEmpty && app.cart.quantity(of: variant.id) >= 1)

        // Cash on delivery.
        let checkout = CheckoutViewModel(config: config, services: app.services, cart: app.cart, user: app.session.user)
        await checkout.load()
        checkout.selectedAddressID = nil
        checkout.savesAddress = false
        checkout.draft = AddressDraft(name: "Fixture Buyer", phone: "9000000000", line1: "1 Test Street", city: "Hubli", postalCode: "580020", country: config.market.country)
        checkout.methodKey = "cod"
        await checkout.placeOrder()
        let placed = try #require(checkout.result, "\(checkout.errorMessage ?? checkout.notice ?? "no message")")
        #expect(placed.order.status == "confirmed" && app.cart.count == 0)

        // The same key again returns the same order.
        let request = CheckoutRequest(address: checkout.draft.cleaned, paymentMethod: "cod", channel: .retail)
        let key = UUID().uuidString
        await app.cart.add(variant.id)
        let first = try await app.services.shop.checkout(request, idempotencyKey: key)
        let second = try await app.services.shop.checkout(request, idempotencyKey: key)
        #expect(!first.replay && second.replay && first.order.id == second.order.id)

        // Read back, then cancel both so the test leaves no open orders.
        let read = OrderDetailViewModel(orderID: placed.order.number, services: app.services)
        await read.loader.load()
        #expect(read.order?.totalMinor == placed.order.totalMinor)
        #expect(await read.cancel(reason: "Smoke test"))
        _ = try await app.services.shop.cancel(orderID: first.order.id, reason: "Smoke test")

        await app.session.signOut()
        #expect(tokens.token() == nil && !app.session.isSignedIn)
    }
}
