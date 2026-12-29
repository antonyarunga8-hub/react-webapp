package com.apseshopping.app.data.api

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class LoginRequest(val email: String, val password: String, val otp: String? = null, val client: String = "android")

@Serializable
data class RegisterRequest(
    val name: String,
    val email: String,
    val phone: String? = null,
    val password: String,
    val client: String = "android",
)

@Serializable
data class AuthResponse(val token: String)

@Serializable
data class EmailRequest(val email: String)

@Serializable
data class MessageResponse(val message: String = "")

@Serializable
data class ChangePasswordRequest(val current: String, val password: String)

@Serializable
data class MeResponse(val user: User? = null)

@Serializable
data class User(
    val id: String,
    val email: String,
    val name: String,
    val phone: String? = null,
    @SerialName("email_verified") val emailVerified: Boolean = false,
    val vendors: List<VendorMembership> = emptyList(),
    val wholesale: Boolean = false,
    @SerialName("business_status") val businessStatus: String? = null,
)

@Serializable
data class VendorMembership(val id: String, val name: String, val status: String = "", val kind: String = "")

@Serializable
data class DeviceSession(
    val id: String,
    val kind: String,
    @SerialName("user_agent") val userAgent: String? = null,
    @SerialName("last_seen_at") val lastSeenAt: String? = null,
    val current: Boolean = false,
)

@Serializable
data class NotificationPage(val unread: Int = 0, val items: List<AppNotification> = emptyList())

@Serializable
data class AppNotification(
    val id: String,
    val title: String,
    val body: String = "",
    val link: String? = null,
    @SerialName("read_at") val readAt: String? = null,
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class ReadRequest(val id: String? = null)

@Serializable
data class NotificationPreferences(
    val transactional: Map<String, Boolean> = emptyMap(),
    val marketing: Map<String, Boolean> = emptyMap(),
    /** Channels the server can actually send on right now. */
    val available: Map<String, Boolean> = emptyMap(),
)

@Serializable
data class PreferenceChange(val channel: String, val topic: String, val enabled: Boolean)

@Serializable
data class DeviceToken(val token: String, val platform: String = "android")

@Serializable
data class DeletionRequest(val password: String, val reason: String? = null)

@Serializable
data class BusinessAccountResponse(val account: BusinessAccount? = null)

@Serializable
data class BusinessAccount(
    val company: String,
    @SerialName("tax_id") val taxId: String? = null,
    val status: String,
    @SerialName("review_note") val reviewNote: String? = null,
)

@Serializable
data class BusinessApplication(
    val company: String,
    @SerialName("tax_id") val taxId: String? = null,
    val website: String? = null,
    val city: String? = null,
    val region: String? = null,
    val country: String? = null,
)

@Serializable
data class TicketSummary(
    val id: String,
    val number: String,
    val subject: String,
    val category: String,
    val status: String,
    @SerialName("updated_at") val updatedAt: String? = null,
)

@Serializable
data class Ticket(
    val id: String,
    val number: String,
    val subject: String,
    val category: String,
    val status: String,
    val csat: Int? = null,
    val messages: List<TicketMessage> = emptyList(),
)

@Serializable
data class TicketMessage(val id: String, @SerialName("from_staff") val fromStaff: Boolean, val body: String, val at: String)

@Serializable
data class NewTicket(
    val subject: String,
    val body: String,
    val category: String,
    @SerialName("order_id") val orderId: String? = null,
)

@Serializable
data class CreatedTicket(val id: String, val number: String)

@Serializable
data class FeedbackRequest(val rating: Int, val comment: String? = null)

@Serializable
data class BodyRequest(val body: String, @SerialName("vendor_id") val vendorId: String? = null)
