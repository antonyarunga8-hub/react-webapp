package com.apseshopping.app.domain

import android.content.SharedPreferences
import androidx.core.content.edit
import java.util.UUID

/**
 * Gives each checkout attempt one Idempotency-Key.
 *
 * The key is stored before the request is sent and stays the same until an answer says the order exists.
 * If the connection drops after the server placed the order, a retry sends the same key and gets that
 * order back instead of a second one. A different basket is a different attempt and gets a new key.
 */
class CheckoutAttempts(private val prefs: SharedPreferences, private val newKey: () -> String = { UUID.randomUUID().toString() }) {
    fun keyFor(basket: String): String {
        val saved = prefs.getString(KEY, null)
        if (saved != null && prefs.getString(BASKET, null) == basket) return saved
        return newKey().also { prefs.edit(commit = true) { putString(KEY, it).putString(BASKET, basket) } }
    }

    fun finished() = prefs.edit(commit = true) { remove(KEY).remove(BASKET) }

    private companion object {
        const val KEY = "checkout_key"
        const val BASKET = "checkout_basket"
    }
}
