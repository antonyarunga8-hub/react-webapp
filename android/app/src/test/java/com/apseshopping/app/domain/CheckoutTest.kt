package com.apseshopping.app.domain

import android.content.Context
import com.apseshopping.app.Routes
import com.apseshopping.app.allRequests
import com.apseshopping.app.buyer
import com.apseshopping.app.context
import com.apseshopping.app.core.ApiException
import com.apseshopping.app.core.NoConnectionException
import com.apseshopping.app.data.api.AddressInput
import com.apseshopping.app.data.api.ApseJson
import com.apseshopping.app.data.api.CheckoutRequest
import com.apseshopping.app.data.api.Quote
import com.apseshopping.app.fixture
import com.apseshopping.app.fixtureResponse
import com.apseshopping.app.json
import com.apseshopping.app.lostAnswer
import com.apseshopping.app.signedInAs
import com.apseshopping.app.testContainer
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CheckoutTest {
    private val routes = Routes("POST /checkout" to { _ -> fixtureResponse("checkout_cod") })
    private val server = MockWebServer().apply { dispatcher = routes }
    private val container = testContainer(server.url("/api/v1/").toString(), signedInAs(buyer))
    private val basket = ApseJson.decodeFromString<Quote>(fixture("cart"))
    private val request = CheckoutRequest(
        AddressInput(name = "Fixture Buyer", phone = "9000000000", line1 = "1 Test Road", city = "Hubli", postalCode = "580020", country = "IN"),
        paymentMethod = "cod",
        channel = "retail",
    )

    @After
    fun stop() = server.shutdown()

    private fun place(quote: Quote = basket) = runBlocking { container.orders.checkout(quote, request) }
    private fun keys() = server.allRequests().filter { it.path == "/api/v1/checkout" }.map { it.getHeader("Idempotency-Key")!! }

    @Test
    fun `a retry after a lost answer sends the same key`() {
        routes.set("POST /checkout") { lostAnswer() }
        assertThrows(NoConnectionException::class.java) { place() }
        routes.set("POST /checkout") { MockResponse().setResponseCode(502) }
        assertThrows(ApiException::class.java) { place() }
        routes.set("POST /checkout") { fixtureResponse("checkout_cod") }
        assertEquals("ORD-2612-000001", place().order.number)
        assertEquals("every attempt used one key", 1, keys().toSet().size)
    }

    @Test
    fun `the key survives the app being closed`() {
        routes.set("POST /checkout") { lostAnswer() }
        assertThrows(NoConnectionException::class.java) { place() }
        val prefs = context.getSharedPreferences("app", Context.MODE_PRIVATE)
        val reopened = CheckoutAttempts(prefs) { error("must not make a new key") }
        val line = basket.lines.single()
        assertEquals(keys().first(), reopened.keyFor("retail:${line.variantId}x${line.qty}"))
    }

    @Test
    fun `the next order gets a new key`() {
        place()
        place()
        assertEquals(2, keys().toSet().size)
    }

    @Test
    fun `a changed basket is a new attempt`() {
        val attempts = CheckoutAttempts(context.getSharedPreferences("attempts", Context.MODE_PRIVATE))
        val first = attempts.keyFor("retail:ax1")
        assertEquals(first, attempts.keyFor("retail:ax1"))
        assertNotEquals(first, attempts.keyFor("retail:ax2"))
    }

    @Test
    fun `the server's reason is passed on when the basket has changed`() {
        routes.set("POST /checkout") { json("""{"error":{"code":"cart_changed","message":"Only 3 of Kettle left."}}""", 409) }
        val error = assertThrows(ApiException::class.java) { place() }
        assertEquals("cart_changed", error.code)
        assertEquals("Only 3 of Kettle left.", error.message)
    }

    @Test
    fun `the order request names the android client and never sends prices`() {
        place()
        val body = server.allRequests().single { it.path == "/api/v1/checkout" }.body.readUtf8()
        assertEquals(
            """{"address":{"name":"Fixture Buyer","phone":"9000000000","line1":"1 Test Road","city":"Hubli","postal_code":"580020","country":"IN"},"payment_method":"cod","channel":"retail","client":"android"}""",
            body,
        )
    }
}
