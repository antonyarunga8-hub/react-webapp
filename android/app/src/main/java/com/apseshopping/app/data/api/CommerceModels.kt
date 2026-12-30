package com.apseshopping.app.data.api

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class CartItem(@SerialName("variant_id") val variantId: String, val qty: Int)

@Serializable
data class QuoteRequest(val items: List<CartItem>, val channel: String, val promo: String? = null)

@Serializable
data class MergeRequest(val items: List<CartItem>)

@Serializable
data class QtyRequest(val qty: Int)

/** A basket priced by the server. The app never adds up prices itself. */
@Serializable
data class Quote(
    val channel: String = "retail",
    val currency: String,
    @SerialName("tax_label") val taxLabel: String? = null,
    val problems: List<QuoteProblem> = emptyList(),
    val groups: List<QuoteGroup> = emptyList(),
    val promotion: Promotion? = null,
    @SerialName("subtotal_minor") val subtotalMinor: Long = 0,
    @SerialName("discount_minor") val discountMinor: Long = 0,
    @SerialName("shipping_minor") val shippingMinor: Long = 0,
    @SerialName("tax_minor") val taxMinor: Long = 0,
    @SerialName("total_minor") val totalMinor: Long = 0,
) {
    val lines get() = groups.flatMap { it.lines }
    val isEmpty get() = groups.isEmpty() && problems.isEmpty()
    val itemCount get() = lines.sumOf { it.qty }
}

@Serializable
data class Promotion(val code: String, val name: String? = null)

@Serializable
data class QuoteProblem(
    @SerialName("variant_id") val variantId: String,
    val code: String,
    val message: String,
    val available: Int? = null,
    val moq: Int? = null,
)

@Serializable
data class QuoteGroup(
    @SerialName("vendor_id") val vendorId: String,
    @SerialName("vendor_name") val vendorName: String,
    @SerialName("vendor_city") val vendorCity: String? = null,
    val lines: List<QuoteLine> = emptyList(),
    @SerialName("shipping_minor") val shippingMinor: Long = 0,
    @SerialName("total_minor") val totalMinor: Long = 0,
)

@Serializable
data class QuoteLine(
    @SerialName("variant_id") val variantId: String,
    @SerialName("product_id") val productId: String,
    val name: String,
    val variant: String? = null,
    val slug: String,
    val emoji: String? = null,
    @SerialName("image_url") val imageUrl: String? = null,
    val available: Int = 0,
    val qty: Int,
    @SerialName("unit_minor") val unitMinor: Long,
    @SerialName("line_minor") val lineMinor: Long,
)

@Serializable
data class AddressInput(
    val label: String? = null,
    val name: String,
    val phone: String,
    val line1: String,
    val line2: String? = null,
    val city: String,
    val region: String? = null,
    @SerialName("postal_code") val postalCode: String,
    val country: String,
)

@Serializable
data class SavedAddress(
    val id: String,
    val label: String? = null,
    val name: String,
    val phone: String,
    val line1: String,
    val line2: String? = null,
    val city: String,
    val region: String? = null,
    @SerialName("postal_code") val postalCode: String,
    val country: String,
    @SerialName("is_default") val isDefault: Boolean = false,
) {
    fun toInput() = AddressInput(label, name, phone, line1, line2, city, region, postalCode, country)
}

@Serializable
data class NewAddress(
    val label: String? = null,
    val name: String,
    val phone: String,
    val line1: String,
    val line2: String? = null,
    val city: String,
    val region: String? = null,
    @SerialName("postal_code") val postalCode: String,
    val country: String,
    @SerialName("is_default") val isDefault: Boolean,
) {
    constructor(a: AddressInput, isDefault: Boolean) :
        this(a.label, a.name, a.phone, a.line1, a.line2, a.city, a.region, a.postalCode, a.country, isDefault)
}

@Serializable
data class CheckoutRequest(
    val address: AddressInput,
    @SerialName("payment_method") val paymentMethod: String,
    val channel: String,
    val promo: String? = null,
    val phone: String? = null,
    val client: String = "android",
    @SerialName("po_reference") val poReference: String? = null,
)

@Serializable
data class CheckoutResponse(
    val order: Order,
    val payment: StartedPayment? = null,
    @SerialName("payment_error") val paymentError: String? = null,
    val replay: Boolean = false,
)

@Serializable
data class StartedPayment(
    val id: String,
    @SerialName("redirect_url") val redirectUrl: String? = null,
    val status: String,
)

@Serializable
data class PayRequest(val provider: String, val phone: String? = null, val client: String = "android")

@Serializable
data class Payment(
    val id: String,
    @SerialName("order_id") val orderId: String? = null,
    @SerialName("invoice_id") val invoiceId: String? = null,
    val provider: String,
    val status: String,
    @SerialName("amount_minor") val amountMinor: Long,
    val currency: String,
    @SerialName("redirect_url") val redirectUrl: String? = null,
    @SerialName("failure_reason") val failureReason: String? = null,
)

@Serializable
data class OrderSummary(
    val id: String,
    val number: String,
    val status: String,
    @SerialName("payment_status") val paymentStatus: String,
    val channel: String = "retail",
    val currency: String,
    @SerialName("total_minor") val totalMinor: Long,
    @SerialName("created_at") val createdAt: String,
    @SerialName("item_count") val itemCount: Int? = null,
    @SerialName("vendor_count") val vendorCount: Int = 1,
)

@Serializable
data class Order(
    val id: String,
    val number: String,
    val channel: String = "retail",
    val currency: String,
    val status: String,
    @SerialName("payment_method") val paymentMethod: String,
    @SerialName("payment_status") val paymentStatus: String,
    val address: OrderAddress = OrderAddress(),
    @SerialName("subtotal_minor") val subtotalMinor: Long,
    @SerialName("discount_minor") val discountMinor: Long = 0,
    @SerialName("shipping_minor") val shippingMinor: Long = 0,
    @SerialName("tax_minor") val taxMinor: Long = 0,
    @SerialName("total_minor") val totalMinor: Long,
    @SerialName("hold_expires_at") val holdExpiresAt: String? = null,
    @SerialName("cancelled_reason") val cancelledReason: String? = null,
    @SerialName("po_reference") val poReference: String? = null,
    @SerialName("created_at") val createdAt: String,
    @SerialName("vendor_orders") val parcels: List<VendorParcel> = emptyList(),
    val returns: List<ReturnRecord> = emptyList(),
    val refunds: List<Refund> = emptyList(),
) {
    val awaitingPayment get() = status == "pending_payment"

    /** Mirrors the server rule: nothing in the order may have shipped yet. The server still decides. */
    val canCancel
        get() = status in setOf("pending_payment", "confirmed", "processing") &&
            parcels.none { it.status == "shipped" || it.status == "delivered" }
}

@Serializable
data class OrderAddress(
    val name: String? = null,
    val phone: String? = null,
    val line1: String? = null,
    val line2: String? = null,
    val city: String? = null,
    val region: String? = null,
    @SerialName("postal_code") val postalCode: String? = null,
    val country: String? = null,
) {
    val lines: List<String>
        get() = listOfNotNull(
            name,
            line1,
            line2,
            listOfNotNull(city, region, postalCode).filter { it.isNotBlank() }.joinToString(", "),
            phone,
        ).filter { it.isNotBlank() }
}

@Serializable
data class VendorParcel(
    val id: String,
    val number: String,
    val status: String,
    @SerialName("total_minor") val totalMinor: Long,
    @SerialName("delivered_at") val deliveredAt: String? = null,
    @SerialName("vendor_name") val vendorName: String,
    val items: List<OrderItem> = emptyList(),
    val shipments: List<Shipment> = emptyList(),
)

@Serializable
data class OrderItem(
    val id: String,
    @SerialName("product_id") val productId: String,
    val name: String,
    val sku: String? = null,
    @SerialName("image_url") val imageUrl: String? = null,
    val qty: Int,
    @SerialName("returned_qty") val returnedQty: Int = 0,
    @SerialName("unit_minor") val unitMinor: Long,
    @SerialName("line_minor") val lineMinor: Long,
)

@Serializable
data class Shipment(
    val id: String,
    val carrier: String? = null,
    @SerialName("tracking_number") val trackingNumber: String? = null,
    @SerialName("tracking_url") val trackingUrl: String? = null,
    val status: String,
    val events: List<ShipmentEvent> = emptyList(),
)

@Serializable
data class ShipmentEvent(val at: String, val status: String, val note: String? = null, val location: String? = null)

@Serializable
data class ReturnRecord(
    val id: String,
    val number: String,
    @SerialName("order_item_id") val orderItemId: String,
    val qty: Int,
    val reason: String,
    val resolution: String,
    val status: String,
    val note: String? = null,
)

@Serializable
data class ReturnRequest(val qty: Int, val reason: String, val detail: String? = null, val resolution: String)

@Serializable
data class Refund(val number: String, @SerialName("amount_minor") val amountMinor: Long, val status: String)

@Serializable
data class ReasonRequest(val reason: String)

@Serializable
data class WishlistIds(@SerialName("product_ids") val productIds: List<String> = emptyList())

@Serializable
data class Invoice(
    val id: String,
    val number: String,
    val kind: String? = null,
    val status: String,
    val currency: String? = null,
    @SerialName("total_minor") val totalMinor: Long,
    @SerialName("issued_at") val issuedAt: String? = null,
    @SerialName("order_id") val orderId: String? = null,
    @SerialName("rfq_id") val rfqId: String? = null,
) {
    /** Customer order invoices are paid through the order, not here. */
    val payable get() = status == "issued" && kind != "customer"
}
