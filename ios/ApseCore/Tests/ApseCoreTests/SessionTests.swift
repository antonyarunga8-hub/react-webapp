import Foundation
import Testing
@testable import ApseCore

@MainActor @Suite struct SessionTests {
    @Test func signInStoresTheTokenAndMergesTheGuestCart() async throws {
        let bench = TestBench()
        try bench.stubAccount()
        try bench.transport.on("POST /auth/login", fixture: "login")
        try bench.transport.on("POST /cart/quote", fixture: "cart")
        let app = try bench.app()
        await app.cart.add("bb96993b-830a-48a9-a240-5b9ff4abee03", quantity: 2)
        #expect(app.cart.count == 2)

        try await app.session.signIn(email: "buyer@fixtures.test", password: "x")
        #expect(app.session.isSignedIn && bench.tokens.token() == "REDACTED")
        let merged = try #require(try bench.transport.bodies("POST /cart/merge").first?["items"] as? [NSDictionary])
        #expect(merged == [["variant_id": "bb96993b-830a-48a9-a240-5b9ff4abee03", "qty": 2]])
        #expect(app.cart.guestItems.isEmpty)
        #expect(app.cart.quote?.itemCount == 3)
    }

    @Test func aFailedMergeKeepsTheItemsAndTriesAgain() async throws {
        let bench = TestBench()
        try bench.stubAccount()
        bench.transport.reset("POST /cart/merge")
        bench.transport.on("POST /cart/merge", fails: APIError.offline)
        bench.transport.on("POST /cart/merge", fails: APIError.offline)
        bench.transport.on("POST /cart/merge", status: 204, json: "")
        try bench.transport.on("POST /auth/login", fixture: "login")
        try bench.transport.on("POST /cart/quote", fixture: "cart")
        let app = try bench.app()
        await app.cart.add("v1")
        try await app.session.signIn(email: "a@b.test", password: "x") // merges, then refreshes: both attempts fail
        #expect(app.cart.guestItems.count == 1)
        await app.cart.refresh()
        #expect(app.cart.guestItems.isEmpty)
    }

    @Test func rejectedTokenEndsTheSession() async throws {
        let bench = TestBench(token: "expired-later")
        try bench.stubAccount()
        try bench.transport.on("GET /config", fixture: "config")
        try bench.transport.on("GET /orders", status: 401, fixture: "error_unauthenticated")
        let app = try bench.app()
        await app.start()
        #expect(app.session.isSignedIn)
        let orders = OrdersViewModel(shop: app.services.shop)
        await orders.load()
        #expect(app.session.state == .guest && bench.tokens.token() == nil)
        #expect(app.session.endedNotice != nil && app.cart.quote == nil)
        #expect(orders.errorMessage == "Sign in to continue.")
    }

    @Test func aLateRejectionCannotEndANewerSession() async throws {
        let bench = TestBench(token: "new")
        try bench.stubAccount()
        let app = try bench.app()
        await app.session.restore()
        await app.session.expire(rejectedToken: "old")
        #expect(app.session.isSignedIn && bench.tokens.token() == "new")
    }

    @Test func wrongPasswordDoesNotEndTheSession() async throws {
        let bench = TestBench(token: "t")
        try bench.stubAccount()
        try bench.transport.on("POST /auth/login", status: 401, fixture: "error_bad_credentials")
        let app = try bench.app()
        await app.start()
        await #expect(throws: APIError.self) { try await app.session.signIn(email: "a@b.test", password: "no") }
        #expect(app.session.isSignedIn)
    }

    @Test func serverSayingNobodyIsSignedInClearsTheToken() async throws {
        let bench = TestBench(token: "revoked")
        try bench.transport.on("GET /me", fixture: "me_guest")
        let app = try bench.app()
        await app.session.restore()
        #expect(app.session.state == .guest && bench.tokens.token() == nil)
    }

    @Test func offlineStartKeepsTheTokenAndRecovers() async throws {
        let bench = TestBench(token: "t")
        bench.transport.on("GET /me", fails: APIError.offline)
        try bench.stubAccount()
        let app = try bench.app()
        await app.session.restore()
        #expect(app.session.needsRestore && bench.tokens.token() == "t")
        await app.session.restore()
        #expect(app.session.isSignedIn)
    }

    @Test func signOutWorksOfflineAndErasesTheAccount() async throws {
        let bench = TestBench(token: "t")
        try bench.stubAccount()
        bench.transport.on("POST /auth/logout", fails: APIError.offline)
        let app = try bench.app()
        await app.session.restore()
        await app.session.signOut()
        #expect(app.session.state == .guest && bench.tokens.token() == nil && app.cart.count == 0)
        #expect(await app.services.cache.entry(key: "me", scope: .account) == nil)
    }

    @Test func asksForTheCodeOnlyWhenTheServerDoes() async throws {
        let bench = TestBench()
        try bench.stubAccount()
        bench.transport.on("POST /auth/login", status: 401, code: "otp_required", message: "Enter the 6-digit code.")
        try bench.transport.on("POST /auth/login", fixture: "login")
        let app = try bench.app()
        let form = AuthViewModel(session: app.session, account: app.services.account)
        (form.email, form.password) = ("staff@fixtures.test", "x")
        #expect(await form.submit() == false)
        #expect(form.needsCode && form.errorMessage == nil && form.notice == "Enter the 6-digit code.")
        #expect(!form.canSubmit)
        form.code = "123 456"
        #expect(await form.submit())
        #expect(try bench.transport.bodies("POST /auth/login")[1]["otp"] as? String == "123456")
        #expect(form.password.isEmpty)
    }
}
