import Foundation
import Testing
@testable import ApseCore

@Suite struct ClientTests {
    @Test func sendsTokenAndEncodesQueries() async throws {
        let bench = TestBench(token: "secret")
        try bench.transport.on("GET /products", fixture: "products")
        _ = try await bench.services.catalogue.products(ProductQuery(text: "usb+c & more"))
        let request = try #require(bench.transport.requests.first)
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer secret")
        #expect(request.url?.absoluteString.contains("q=usb%2Bc%20%26%20more") == true)
    }

    @Test func signInNeverCarriesAnOldToken() async throws {
        let bench = TestBench(token: "old")
        try bench.transport.on("POST /auth/login", fixture: "login")
        _ = try await bench.services.account.signIn(email: "a@b.test", password: "x", code: nil)
        #expect(bench.transport.requests[0].value(forHTTPHeaderField: "Authorization") == nil)
        let body = try bench.transport.bodies("POST /auth/login")[0]
        #expect(body["client"] as? String == "ios" && body["otp"] == nil)
    }

    @Test func surfacesServerMessagesAndFields() async throws {
        let bench = TestBench(token: "t")
        try bench.transport.on("POST /me/addresses", status: 400, fixture: "error_validation")
        let error = await apiError { try await bench.services.account.addAddress(AddressDraft(country: "IN"), isDefault: false) }
        #expect(error?.serverError?.fields["phone"] == "Required")
        #expect(error?.leavesOutcomeUnknown == false)
    }

    @Test func proxyErrorPagesBecomeAReadableMessage() async throws {
        let bench = TestBench()
        bench.transport.on("GET /config", status: 502, json: "<html>Bad gateway</html>")
        let error = await apiError { try await bench.services.catalogue.config() }
        #expect(error?.code == "http_502" && error?.message.contains("html") == false)
        #expect(error?.leavesOutcomeUnknown == true)
    }

    @Test func removingAPhoneNumberSendsNull() async throws {
        let bench = TestBench(token: "t")
        bench.transport.on("PATCH /me", status: 204, json: "")
        try await bench.services.account.updateProfile(name: "A", phone: nil)
        #expect(try bench.transport.bodies("PATCH /me")[0]["phone"] is NSNull)
    }
}

@Suite struct OfflineCacheTests {
    @Test func fallsBackToSavedContentOnlyWhenUnreachable() async throws {
        let bench = TestBench()
        try bench.transport.on("GET /products", fixture: "products")
        let live = try await bench.services.catalogue.products(ProductQuery())
        #expect(live.savedAt == nil)

        bench.transport.reset("GET /products")
        bench.transport.on("GET /products", fails: APIError.offline)
        let saved = try await bench.services.catalogue.products(ProductQuery())
        #expect(saved.savedAt != nil && saved.value.items == live.value.items)
        // Another search was never saved, so it is reported as offline rather than shown wrongly.
        await #expect(throws: APIError.offline) { try await bench.services.catalogue.products(ProductQuery(text: "camera")) }

        bench.transport.reset("GET /products")
        bench.transport.on("GET /products", status: 400, code: "invalid_request")
        await #expect(throws: APIError.self) { try await bench.services.catalogue.products(ProductQuery()) }
    }

    @Test func signedInAnswersAreErasedWithTheAccount() async throws {
        let bench = TestBench(token: "t")
        try bench.transport.on("GET /orders", fixture: "orders")
        _ = try await bench.services.shop.orders()
        bench.transport.reset("GET /orders")
        bench.transport.on("GET /orders", fails: APIError.offline)
        #expect(try await bench.services.shop.orders().savedAt != nil)
        await bench.cache.erase(.account)
        await #expect(throws: APIError.offline) { try await bench.services.shop.orders() }
    }

    @Test func lateAnswersCannotRefillAnErasedCache() async {
        let cache = OfflineCache(directory: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString))
        let ticket = await cache.ticket(for: .account)
        await cache.erase(.account)
        await cache.store(Data("late".utf8), key: "orders", ticket: ticket)
        #expect(await cache.entry(key: "orders", scope: .account) == nil)
    }

    @Test func staysWithinItsLimit() async {
        let cache = OfflineCache(directory: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), maxEntries: 3)
        for index in 0..<4 { await cache.store(Data(), key: "k\(index)", ticket: await cache.ticket(for: .shared)) }
        #expect(await cache.entry(key: "k0", scope: .shared) == nil)
        #expect(await cache.entry(key: "k3", scope: .shared) != nil)
    }
}
