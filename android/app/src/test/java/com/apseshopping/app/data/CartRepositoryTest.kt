package com.apseshopping.app.data

import com.apseshopping.app.MemorySessionStore
import com.apseshopping.app.Routes
import com.apseshopping.app.allRequests
import com.apseshopping.app.core.ApiException
import com.apseshopping.app.fixtureResponse
import com.apseshopping.app.json
import com.apseshopping.app.memoryDatabase
import com.apseshopping.app.noContent
import com.apseshopping.app.testContainer
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CartRepositoryTest {
    private val v1 = "bb96993b-830a-48a9-a240-5b9ff4abee03"
    private val v2 = "c0fab0de-e754-4a92-b1fb-7704225fef28"
    private val routes = Routes(
        "POST /auth/login" to { _ -> json("""{"user":{},"token":"t1"}""") },
        "GET /me" to { _ -> fixtureResponse("me_buyer") },
        "GET /wishlist" to { _ -> json("""{"product_ids":[]}""") },
        "GET /cart" to { _ -> fixtureResponse("cart") },
        "POST /cart/merge" to { _ -> noContent() },
        "POST /cart/quote" to { _ -> fixtureResponse("quote_problems") },
        "POST /auth/logout" to { _ -> noContent() },
        "PUT /cart/items/$v1" to { _ -> noContent() },
    )
    private val server = MockWebServer().apply { dispatcher = routes }
    private val database = memoryDatabase()
    private val container = testContainer(server.url("/api/v1/").toString(), MemorySessionStore(), database)

    @After
    fun stop() = server.shutdown()

    private fun guestLines() = runBlocking { database.guestCart().all().associate { it.variantId to it.qty } }
    private fun bodies(route: String) = server.allRequests().filter { "${it.method} ${it.requestUrl!!.encodedPath}" == route }.map { it.body.readUtf8() }

    @Test
    fun `a guest basket stays on the device and is priced by the server`() = runBlocking {
        container.cart.add(v1, 1)
        container.cart.add(v1, 2)
        container.cart.add(v2, 1)
        assertEquals(mapOf(v1 to 3, v2 to 1), guestLines())
        val quote = container.cart.load()
        assertEquals(2, quote.problems.size)
        assertEquals(
            """{"items":[{"variant_id":"$v1","qty":3},{"variant_id":"$v2","qty":1}],"channel":"retail"}""",
            bodies("POST /api/v1/cart/quote").single(),
        )
        withTimeout(5_000) { container.cart.count.first { it == 4 } }
        Unit
    }

    @Test
    fun `setting zero removes a guest line`() = runBlocking {
        container.cart.add(v1, 2)
        container.cart.setQty(v1, 0)
        assertTrue(guestLines().isEmpty())
    }

    @Test
    fun `signing in merges the guest basket once and empties it`() = runBlocking {
        container.cart.add(v1, 3)
        container.auth.signIn("buyer@fixtures.test", "pw", null)
        assertTrue(guestLines().isEmpty())
        container.cart.load()
        assertEquals(listOf("""{"items":[{"variant_id":"$v1","qty":3}]}"""), bodies("POST /api/v1/cart/merge"))
    }

    @Test
    fun `a failed merge keeps the basket and is finished later`() = runBlocking {
        container.cart.add(v1, 3)
        routes.set("POST /cart/merge") { MockResponse().setResponseCode(500) }
        container.auth.signIn("buyer@fixtures.test", "pw", null)
        assertTrue("sign-in itself worked", container.session.signedIn)
        assertEquals(mapOf(v1 to 3), guestLines())

        routes.set("POST /cart/merge") { noContent() }
        container.cart.load()
        assertTrue(guestLines().isEmpty())
    }

    @Test
    fun `adding while signed in builds on the quantity the server has`() = runBlocking {
        container.auth.signIn("buyer@fixtures.test", "pw", null)
        container.cart.add(v1, 2) // the server's basket holds 1
        assertEquals("""{"qty":3}""", bodies("PUT /api/v1/cart/items/$v1").single())
    }

    @Test
    fun `a refused promotion code is reported`() {
        runBlocking { container.auth.signIn("buyer@fixtures.test", "pw", null) }
        routes.set("GET /cart") { request ->
            if (request.requestUrl!!.queryParameter("promo") == "BAD") json("""{"error":{"code":"promo_invalid","message":"That promotion code is not valid."}}""", 400) else fixtureResponse("cart")
        }
        container.cart.promo.value = "BAD"
        val error = org.junit.Assert.assertThrows(ApiException::class.java) { runBlocking { container.cart.load() } }
        assertEquals("That promotion code is not valid.", error.message)
    }

    @Test
    fun `signing out clears personal data even when the server is unreachable`() = runBlocking {
        container.auth.signIn("buyer@fixtures.test", "pw", null)
        container.cart.load()
        routes.offline = true
        container.auth.signOut()
        assertEquals(null, container.session.token)
        withTimeout(5_000) { container.cart.count.first { it == 0 } }
        withTimeout(5_000) { while (database.cache().find("wishlist", com.apseshopping.app.buyer.id) != null) kotlinx.coroutines.delay(20) }
    }

    @Test
    fun `a session the server has forgotten ends when the profile is refreshed`() = runBlocking {
        container.auth.signIn("buyer@fixtures.test", "pw", null)
        routes.set("GET /me") { fixtureResponse("me_guest") } // the server answers 200 with no user
        container.auth.refreshUser()
        assertEquals(false, container.session.signedIn)
    }
}
