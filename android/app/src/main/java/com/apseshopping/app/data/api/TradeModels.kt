package com.apseshopping.app.data.api

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Service(
    val id: String,
    val slug: String,
    val title: String,
    val description: String = "",
    val category: String? = null,
    /** fixed, hourly or quote */
    val pricing: String,
    @SerialName("price_minor") val priceMinor: Long? = null,
    @SerialName("duration_min") val durationMin: Int = 0,
    val city: String? = null,
    @SerialName("image_url") val imageUrl: String? = null,
    @SerialName("cancel_window_hours") val cancelWindowHours: Int = 0,
    @SerialName("rating_avg") val ratingAvg: Double? = null,
    @SerialName("rating_count") val ratingCount: Int = 0,
    @SerialName("vendor_name") val vendorName: String = "",
    val hours: List<ServiceHours> = emptyList(),
    val reviews: List<Review> = emptyList(),
)

/** [weekday] counts from Sunday = 0. */
@Serializable
data class ServiceHours(val weekday: Int, val opens: String, val closes: String)

@Serializable
data class SlotPage(@SerialName("time_zone") val timeZone: String, val items: List<Slot> = emptyList())

@Serializable
data class Slot(@SerialName("starts_at") val startsAt: String, @SerialName("ends_at") val endsAt: String)

@Serializable
data class BookRequest(@SerialName("starts_at") val startsAt: String, val address: String? = null, val notes: String? = null)

@Serializable
data class Booking(
    val id: String,
    val number: String,
    @SerialName("starts_at") val startsAt: String,
    @SerialName("ends_at") val endsAt: String? = null,
    val status: String,
    @SerialName("price_minor") val priceMinor: Long? = null,
    val currency: String,
    val address: String? = null,
    val notes: String? = null,
    @SerialName("service_title") val serviceTitle: String? = null,
    @SerialName("vendor_name") val vendorName: String? = null,
    val messages: List<BookingMessage> = emptyList(),
) {
    val canCancel get() = status == "requested" || status == "confirmed"
}

@Serializable
data class BookingMessage(
    val id: String,
    val body: String,
    val at: String,
    @SerialName("from_customer") val fromCustomer: Boolean = false,
)

@Serializable
data class RfqContact(val name: String, val phone: String, val company: String? = null)

@Serializable
data class NewRfq(
    val title: String,
    val description: String,
    val category: String? = null,
    val qty: Int,
    val unit: String,
    @SerialName("target_unit_minor") val targetUnitMinor: Long? = null,
    @SerialName("needed_by") val neededBy: String? = null,
    val city: String? = null,
    @SerialName("sample_required") val sampleRequired: Boolean = false,
    @SerialName("quality_requirements") val qualityRequirements: String? = null,
    val contact: RfqContact,
)

@Serializable
data class RfqSummary(
    val id: String,
    val number: String,
    val title: String,
    val qty: Int,
    val unit: String,
    val status: String,
    @SerialName("open_quotes") val openQuotes: Int = 0,
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class Rfq(
    val id: String,
    val number: String,
    val title: String,
    val description: String = "",
    val qty: Int,
    val unit: String,
    val currency: String,
    val status: String,
    val side: String = "buyer",
    @SerialName("needed_by") val neededBy: String? = null,
    val city: String? = null,
    @SerialName("sample_required") val sampleRequired: Boolean = false,
    @SerialName("quality_requirements") val qualityRequirements: String? = null,
    @SerialName("target_unit_minor") val targetUnitMinor: Long? = null,
    val quotations: List<Quotation> = emptyList(),
    val messages: List<RfqMessage> = emptyList(),
    val vendors: List<RfqVendor> = emptyList(),
    val invoice: Invoice? = null,
) {
    val open get() = status in setOf("open", "quoted", "negotiating")
}

@Serializable
data class RfqVendor(val id: String, val name: String)

@Serializable
data class Quotation(
    val id: String,
    val number: String,
    @SerialName("vendor_id") val vendorId: String,
    @SerialName("vendor_name") val vendorName: String = "",
    val revision: Int = 1,
    @SerialName("unit_minor") val unitMinor: Long,
    val qty: Int,
    @SerialName("shipping_minor") val shippingMinor: Long = 0,
    val moq: Int? = null,
    @SerialName("lead_time_days") val leadTimeDays: Int? = null,
    @SerialName("shipping_terms") val shippingTerms: String? = null,
    val notes: String? = null,
    @SerialName("valid_until") val validUntil: String,
    @SerialName("proposed_by") val proposedBy: String,
    val status: String,
)

@Serializable
data class RfqMessage(
    val id: Long,
    @SerialName("vendor_id") val vendorId: String,
    @SerialName("sender_side") val senderSide: String,
    val body: String,
    val at: String,
    @SerialName("vendor_name") val vendorName: String? = null,
)

@Serializable
data class CounterOffer(
    @SerialName("unit_minor") val unitMinor: Long,
    val qty: Int,
    @SerialName("shipping_minor") val shippingMinor: Long,
    val notes: String? = null,
    @SerialName("valid_until") val validUntil: String,
    @SerialName("vendor_id") val vendorId: String,
)

@Serializable
data class AcceptedQuotation(@SerialName("invoice_id") val invoiceId: String, val number: String)

/** One seller's part of an order, as the seller sees it. */
@Serializable
data class Fulfilment(
    val id: String,
    val number: String,
    val status: String,
    val items: String? = null,
    @SerialName("customer_name") val customerName: String? = null,
    val address: OrderAddress = OrderAddress(),
    @SerialName("payment_status") val paymentStatus: String = "",
    @SerialName("payment_method") val paymentMethod: String = "",
    val currency: String,
    @SerialName("total_minor") val totalMinor: Long,
    @SerialName("payable_minor") val payableMinor: Long? = null,
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class FulfilmentDetail(val item: Fulfilment, val actions: List<String> = emptyList())
