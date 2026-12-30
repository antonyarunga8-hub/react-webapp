package com.apseshopping.app.ui

import com.apseshopping.app.Routes
import com.apseshopping.app.fixtureResponse
import com.apseshopping.app.json
import com.apseshopping.app.noContent

const val EARPHONES = "bluetooth-earphones-active-noise-cancelling-pro"
const val COD_ORDER = "201000b6-865c-449e-ac68-a09c84d3e511"
const val PAID_ORDER = "f0f49f77-3a9e-4681-971e-3af4037dec40"
const val PAYMENT = "30e55dc1-9f51-4ec9-8063-60c10edad03f"
const val BOOKING = "dbcba9ad-3395-476c-a21d-fc10a483c3b9"
const val RFQ = "0b8b53d3-8b98-4a6a-9157-99b431fa3e3f"
const val TICKET = "7a17310d-b178-4e47-b932-aafa4ab60046"
const val SELLER_ORDER = "3f9da68d-bed8-46f9-a741-ee111198041a"

/** A shop that answers every read with a captured response. */
fun shopRoutes(me: String): Routes {
    fun reads(path: String, fixture: String) = "GET $path" to { _: okhttp3.mockwebserver.RecordedRequest -> fixtureResponse(fixture) }
    return Routes(
        reads("/config", "config"), reads("/content", "content"), reads("/categories", "categories"),
        reads("/products", "products"), reads("/products/$EARPHONES", "product"), reads("/search/suggestions", "suggestions"),
        reads("/me", me), reads("/me/notifications", "notifications"), reads("/me/notification-preferences", "notification_preferences"),
        reads("/me/sessions", "sessions"), reads("/me/invoices", "invoices"), reads("/business-account", "business_account"),
        reads("/orders", "orders"), reads("/orders/$COD_ORDER", "order_delivered"), reads("/payments/$PAYMENT", "payment_pending"),
        reads("/cart", "cart"), reads("/services", "services"), reads("/services/fixture-camera-cleaning", "service"),
        reads("/services/fixture-camera-cleaning/slots", "slots"), reads("/bookings", "bookings"), reads("/bookings/$BOOKING", "booking"),
        reads("/rfqs", "rfqs"), reads("/rfqs/$RFQ", "rfq_quoted"), reads("/tickets", "tickets"), reads("/tickets/$TICKET", "ticket"),
        reads("/vendor/r/fulfilment", "vendor_fulfilment"), reads("/vendor/r/fulfilment/$SELLER_ORDER", "vendor_fulfilment_detail"),
        "GET /me/addresses" to { _ -> json("""{"items":[]}""") },
        "GET /wishlist" to { _ -> json("""{"product_ids":["12b1b669-40ba-41a7-8f2b-61a6333a5ac3"]}""") },
        "POST /cart/quote" to { _ -> fixtureResponse("quote_problems") },
        "POST /cart/merge" to { _ -> noContent() },
        "POST /me/notifications/read" to { _ -> noContent() },
        "POST /checkout" to { _ -> fixtureResponse("checkout_cod") },
        "POST /auth/login" to { _ -> json("""{"user":{},"token":"t1"}""") },
        "POST /auth/logout" to { _ -> noContent() },
    )
}
