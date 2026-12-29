package com.apseshopping.app.live

import com.apseshopping.app.MemorySessionStore
import com.apseshopping.app.core.MoneyFormatter
import com.apseshopping.app.data.api.AddressInput
import com.apseshopping.app.data.api.CheckoutRequest
import com.apseshopping.app.data.repo.ProductFilter
import com.apseshopping.app.testContainer
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * Talks to a real server with the fixture accounts, through the same code the app uses. It places one order.
 * Runs only with -PliveApiUrl=http://localhost:4000/api/v1/ and is skipped otherwise.
 */
@RunWith(RobolectricTestRunner::class)
class LiveSmokeTest {
    @Test
    fun `browse, sign in, buy with cash on delivery and read the order`() {
        val url = System.getProperty("live.api.url")
        assumeTrue("No live server given", url != null)
        val app = testContainer(url!!, MemorySessionStore())
        runBlocking {
            val config = app.catalogue.loadConfig()
            val money = MoneyFormatter(config.market.currency, config.market.locale)
            val home = app.catalogue.home()
            assertNull("came from the server, not a cache", home.savedAt)
            val product = app.catalogue.search(ProductFilter(inStock = true), 0).value.items.first { it.available > 1 }
            val detail = app.catalogue.product(product.slug).value
            val variant = detail.variants.first { it.available > 0 }

            app.cart.add(variant.id, 1)
            assertEquals(variant.priceMinor, app.cart.load().subtotalMinor)

            app.auth.signIn("buyer@fixtures.test", "fixture password 1", null)
            val basket = app.cart.load()
            assertTrue("the guest basket was merged", basket.lines.any { it.variantId == variant.id })
            assertTrue(basket.problems.toString(), basket.problems.isEmpty())

            val address = AddressInput(name = "Fixture Buyer", phone = "9000000000", line1 = "1 Test Road", city = "Hubli", postalCode = "580020", country = config.market.country)
            val placed = app.orders.checkout(basket, CheckoutRequest(address, "cod", "retail"))
            assertFalse(placed.replay)
            assertEquals("confirmed", placed.order.status)

            val order = app.orders.order(placed.order.id).value
            assertEquals(placed.order.number, order.number)
            assertEquals(basket.totalMinor, order.totalMinor)
            assertEquals(order.id, app.orders.orders(0).value.items.first().id)
            assertTrue(app.cart.load().isEmpty)
            println("Live order ${order.number} for ${money.format(order.totalMinor, order.currency)}")
            app.auth.signOut()
        }
    }
}
