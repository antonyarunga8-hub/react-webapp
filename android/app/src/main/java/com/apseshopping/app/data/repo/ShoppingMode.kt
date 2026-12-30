package com.apseshopping.app.data.repo

import android.content.SharedPreferences
import androidx.core.content.edit
import com.apseshopping.app.data.session.SessionManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

enum class Channel(val key: String) { RETAIL("retail"), WHOLESALE("wholesale") }

/** Retail or wholesale. Wholesale applies only while the server says the business account is verified. */
class ShoppingMode(private val prefs: SharedPreferences, private val session: SessionManager, scope: CoroutineScope) {
    private val wanted = MutableStateFlow(prefs.getBoolean(KEY, false))

    val channel: StateFlow<Channel> = combine(wanted, session.user) { wholesale, user -> resolve(wholesale, user?.wholesale == true) }
        .stateIn(scope, SharingStarted.Eagerly, resolve(wanted.value, session.user.value?.wholesale == true))

    /** The mode right now, without waiting for the flow. */
    val current: Channel get() = resolve(wanted.value, session.user.value?.wholesale == true)

    fun setWholesale(on: Boolean) {
        prefs.edit { putBoolean(KEY, on) }
        wanted.value = on
    }

    private fun resolve(wholesale: Boolean, verified: Boolean) = if (wholesale && verified) Channel.WHOLESALE else Channel.RETAIL

    private companion object {
        const val KEY = "wholesale_mode"
    }
}
