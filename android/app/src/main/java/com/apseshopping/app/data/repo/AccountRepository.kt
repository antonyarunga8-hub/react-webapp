package com.apseshopping.app.data.repo

import com.apseshopping.app.data.api.AddressInput
import com.apseshopping.app.data.api.ApseApi
import com.apseshopping.app.data.api.BodyRequest
import com.apseshopping.app.data.api.BusinessApplication
import com.apseshopping.app.data.api.ChangePasswordRequest
import com.apseshopping.app.data.api.DeletionRequest
import com.apseshopping.app.data.api.FeedbackRequest
import com.apseshopping.app.data.api.NewAddress
import com.apseshopping.app.data.api.NewTicket
import com.apseshopping.app.data.api.PreferenceChange
import com.apseshopping.app.data.api.ReadRequest
import com.apseshopping.app.data.local.ResponseCache
import java.io.OutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Profile, addresses, sessions, notifications, privacy, wholesale application and support requests. */
class AccountRepository(private val api: ApseApi, private val cache: ResponseCache) {
    private val _unread = MutableStateFlow(0)
    val unread: StateFlow<Int> = _unread.asStateFlow()

    /** An empty phone number is sent as null, which removes it. */
    suspend fun updateProfile(name: String, phone: String) = api.updateMe(
        buildJsonObject {
            put("name", name.trim())
            if (phone.isBlank()) put("phone", JsonNull) else put("phone", phone.trim())
        },
    )

    suspend fun changePassword(current: String, new: String) = api.changePassword(ChangePasswordRequest(current, new))
    suspend fun sessions() = cache.personal("sessions") { api.sessions() }.map { it.items }
    suspend fun endSession(id: String) = api.endSession(id)

    suspend fun addresses() = cache.personal("addresses") { api.addresses() }.map { it.items }
    suspend fun saveAddress(address: AddressInput, isDefault: Boolean) = api.saveAddress(NewAddress(address, isDefault))
    suspend fun deleteAddress(id: String) = api.deleteAddress(id)

    suspend fun notifications() =
        cache.personal("notifications") { api.notifications() }.also { _unread.value = it.value.unread }.map { it.items }

    suspend fun markRead(id: String?) {
        api.markRead(ReadRequest(id))
        notifications()
    }

    suspend fun preferences() = cache.personal("preferences") { api.preferences() }
    suspend fun setPreference(change: PreferenceChange) = api.setPreference(change)

    suspend fun exportData(target: OutputStream) = withContext(Dispatchers.IO) {
        api.exportData().use { body -> target.use { body.byteStream().copyTo(it) } }
        Unit
    }

    suspend fun requestDeletion(password: String, reason: String?) = api.requestDeletion(DeletionRequest(password, reason))

    suspend fun businessAccount() = cache.personal("business") { api.businessAccount() }.map { it.account }
    suspend fun applyForBusiness(application: BusinessApplication) = api.applyForBusiness(application)

    suspend fun tickets() = cache.personal("tickets") { api.tickets() }.map { it.items }
    suspend fun ticket(id: String) = cache.personal("ticket:$id") { api.ticket(id) }
    suspend fun openTicket(ticket: NewTicket) = api.createTicket(ticket)
    suspend fun reply(id: String, body: String) = api.replyToTicket(id, BodyRequest(body))
    suspend fun rate(id: String, rating: Int) = api.rateTicket(id, FeedbackRequest(rating))

    fun reset() {
        _unread.value = 0
    }
}
