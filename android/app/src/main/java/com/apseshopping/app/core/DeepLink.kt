package com.apseshopping.app.core

import java.net.URI
import java.net.URLDecoder

/** The places in the app that a web link, an apse:// link or a notification can open. */
sealed interface DeepLink {
    data class Product(val id: String) : DeepLink
    data class Category(val slug: String) : DeepLink
    data class Orders(val orderId: String? = null) : DeepLink
    data object Bookings : DeepLink
    data class PaymentReturn(val paymentId: String) : DeepLink
    data class Rfq(val id: String) : DeepLink
    data class Ticket(val id: String) : DeepLink
}

object DeepLinks {
    private val SEGMENT = Regex("[\\w-]{1,120}")

    /**
     * Accepts https links on [host], apse:// links, and the site-relative paths used in notifications.
     * Anything else gives null: an unknown link must never open a screen by accident.
     */
    fun parse(link: String?, host: String): DeepLink? {
        val uri = link?.let { runCatching { URI(it.trim()) }.getOrNull() } ?: return null
        val path = when (uri.scheme?.lowercase()) {
            "https" -> if (uri.host.equals(host, ignoreCase = true)) uri.path else return null
            "apse" -> "/" + uri.rawAuthority.orEmpty() + uri.path.orEmpty() // apse://category/x keeps "category" in the authority
            null -> if (uri.rawAuthority == null) uri.path else return null
            else -> return null
        } ?: return null
        val parts = path.split('/').filter { it.isNotEmpty() }
        if (parts.any { !SEGMENT.matches(it) }) return null
        val query = query(uri.rawQuery)
        val first = parts.getOrNull(0)
        return when {
            parts.size == 2 && first == "product-info" -> DeepLink.Product(parts[1])
            parts.size == 2 && first == "category" -> DeepLink.Category(parts[1])
            parts.size == 2 && first == "rfq" -> DeepLink.Rfq(parts[1])
            parts.size == 2 && first == "support" -> DeepLink.Ticket(parts[1])
            parts.size == 3 && first == "payment" && parts[1] == "return" -> DeepLink.PaymentReturn(parts[2])
            parts.size == 1 && first == "my-orders" ->
                if (query["tab"] == "bookings") DeepLink.Bookings else DeepLink.Orders(query["order"]?.takeIf(SEGMENT::matches))
            else -> null
        }
    }

    private fun query(raw: String?): Map<String, String> = raw.orEmpty().split('&').filter { '=' in it }.associate {
        val (k, v) = it.split('=', limit = 2)
        k to runCatching { URLDecoder.decode(v, "UTF-8") }.getOrDefault("")
    }
}
