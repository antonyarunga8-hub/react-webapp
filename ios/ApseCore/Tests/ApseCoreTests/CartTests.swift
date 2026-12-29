import Foundation
import Testing
@testable import ApseCore

@MainActor @Suite struct CartTests {
    @Test func guestCartSurvivesARestartAndPricesOnTheServer() async throws {
        let bench = TestBench()
        try bench.transport.on("POST /cart/quote", fixture: "cart")
        let cart = bench.cart(signedIn: false)
        await cart.add("a")
        await cart.add("a", quantity: 2)
        await cart.add("b")
        #expect(cart.count == 4 && cart.quote?.totalMinor == 2_004_600)
        #expect(bench.cart(signedIn: false).guestItems == [CartItem(variantId: "a", qty: 3), CartItem(variantId: "b", qty: 1)])
        await cart.remove("a")
        #expect(bench.cart(signedIn: false).guestItems == [CartItem(variantId: "b", qty: 1)])
    }

    @Test func offlineGuestKeepsItemsWithoutInventedPrices() async throws {
        let bench = TestBench()
        bench.transport.on("POST /cart/quote", fails: APIError.offline)
        let cart = bench.cart(signedIn: false)
        await cart.add("a")
        #expect(cart.count == 1 && cart.quote == nil && cart.errorMessage == APIError.offline.message)
    }

    @Test func anEmptyGuestCartNeedsNoRequest() async {
        let bench = TestBench()
        let cart = bench.cart(signedIn: false)
        await cart.refresh()
        #expect(bench.transport.requests.isEmpty && cart.errorMessage == nil)
    }

    @Test func signedInAddKeepsTheExistingQuantity() async throws {
        let bench = TestBench(token: "t")
        try bench.stubAccount()
        let variant = "bb96993b-830a-48a9-a240-5b9ff4abee03" // two already in the recorded cart
        bench.transport.on("PUT /cart/items/\(variant)", status: 204, json: "")
        await bench.cart(signedIn: true).add(variant)
        #expect(try bench.transport.bodies("PUT /cart/items/\(variant)")[0]["qty"] as? Int == 3)
    }

    @Test func signedInAddStopsWhenTheCartCannotBeRead() async {
        let bench = TestBench(token: "t")
        bench.transport.on("GET /cart", fails: APIError.offline)
        #expect(await bench.cart(signedIn: true).add("v") == false)
        #expect(bench.transport.requests.allSatisfy { $0.httpMethod == "GET" })
    }

    @Test func aBadPromoCodeDoesNotHideTheCart() async throws {
        let bench = TestBench(token: "t")
        bench.transport.on("GET /cart", status: 400, code: "promo_invalid", message: "That promotion code is not valid.")
        try bench.transport.on("GET /cart", fixture: "cart")
        let cart = bench.cart(signedIn: true)
        await cart.applyPromo("NOPE")
        #expect(cart.promoError == "That promotion code is not valid." && cart.promo == nil && cart.quote != nil)
    }

    @Test func wholesaleModeIsOnlyForVerifiedAccounts() async throws {
        let bench = TestBench(token: "t")
        try bench.stubAccount(user: "me_seller")
        let app = try bench.app()
        await app.session.restore()
        await app.use(.wholesale)
        #expect(app.channel == .retail)
    }

    @Test func wishlistPutsTheHeartBackWhenRefused() async {
        let bench = TestBench(token: "t")
        bench.transport.on("PUT /wishlist/p1", status: 409, code: "in_use", message: "No such product.")
        let wishlist = WishlistModel(services: bench.services)
        await wishlist.toggle("p1")
        #expect(!wishlist.contains("p1") && wishlist.errorMessage == "No such product.")
    }
}
