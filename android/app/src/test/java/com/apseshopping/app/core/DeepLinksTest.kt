package com.apseshopping.app.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DeepLinksTest {
    private val host = "shop.example.com"
    private fun parse(link: String?) = DeepLinks.parse(link, host)

    @Test
    fun `opens the web addresses the site uses`() {
        assertEquals(DeepLink.Product("canon-r100"), parse("https://shop.example.com/product-info/canon-r100"))
        assertEquals(DeepLink.Category("home-appliances"), parse("https://shop.example.com/category/home-appliances?utm_source=x"))
        assertEquals(DeepLink.Orders(), parse("https://shop.example.com/my-orders"))
        assertEquals(DeepLink.PaymentReturn("30e55dc1-9f51-4ec9-8063-60c10edad03f"), parse("https://shop.example.com/payment/return/30e55dc1-9f51-4ec9-8063-60c10edad03f?app=1"))
    }

    @Test
    fun `opens the same places through the app scheme`() {
        assertEquals(DeepLink.Product("canon-r100"), parse("apse://product-info/canon-r100"))
        assertEquals(DeepLink.Orders(), parse("apse://my-orders"))
        assertEquals(DeepLink.PaymentReturn("p-1"), parse("apse://payment/return/p-1"))
    }

    @Test
    fun `opens the paths the server puts in notifications`() {
        assertEquals(DeepLink.Orders("f0f49f77-3a9e"), parse("/my-orders?order=f0f49f77-3a9e"))
        assertEquals(DeepLink.Bookings, parse("/my-orders?tab=bookings"))
        assertEquals(DeepLink.Rfq("b9155aa8"), parse("/rfq/b9155aa8"))
        assertEquals(DeepLink.Ticket("7a17310d"), parse("/support/7a17310d"))
    }

    @Test
    fun `ignores other sites, other schemes and unknown or unsafe paths`() {
        val refused = listOf(
            null, "", "not a link", "https://evil.example/product-info/1", "https://shop.example.com.evil.example/product-info/1",
            "http://shop.example.com/product-info/1", "//evil.example/product-info/1", "javascript:alert(1)", "intent://product-info/1",
            "https://shop.example.com/", "https://shop.example.com/admin", "https://shop.example.com/product-info/",
            "https://shop.example.com/product-info/a/b", "apse://product-info/..%2F..%2Fme", "/product-info/%2e%2e",
        )
        for (link in refused) assertNull("$link", parse(link))
    }

    @Test
    fun `drops an order id that is not one`() = assertEquals(DeepLink.Orders(), parse("/my-orders?order=../me"))
}
