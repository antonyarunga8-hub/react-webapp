package com.apseshopping.app.data.session

import android.content.Context
import androidx.core.content.edit
import com.apseshopping.app.data.api.ApseJson
import com.apseshopping.app.data.api.User
import java.util.Base64
import kotlinx.serialization.Serializable

@Serializable
data class SavedSession(val token: String, val user: User)

interface SessionStore {
    fun read(): SavedSession?
    fun write(session: SavedSession)
    fun clear()
}

/** Keeps the bearer token and profile encrypted. The file is excluded from backup (see data_extraction_rules.xml). */
class EncryptedSessionStore(
    context: Context,
    private val cipher: TokenCipher = TokenCipher(TokenCipher::keystoreKey),
) : SessionStore {
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)

    override fun read(): SavedSession? {
        val sealed = prefs.getString(KEY, null) ?: return null
        return runCatching {
            ApseJson.decodeFromString<SavedSession>(cipher.decrypt(Base64.getDecoder().decode(sealed)).decodeToString())
        }.getOrElse {
            clear() // unreadable, for example after the Keystore was reset: the person signs in again
            null
        }
    }

    override fun write(session: SavedSession) {
        val sealed = cipher.encrypt(ApseJson.encodeToString(SavedSession.serializer(), session).encodeToByteArray())
        prefs.edit { putString(KEY, Base64.getEncoder().encodeToString(sealed)) }
    }

    override fun clear() = prefs.edit { clear() }

    private companion object {
        const val KEY = "sealed"
    }
}
