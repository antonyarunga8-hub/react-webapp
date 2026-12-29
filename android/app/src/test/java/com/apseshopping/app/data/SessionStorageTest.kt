package com.apseshopping.app.data

import android.content.Context
import com.apseshopping.app.buyer
import com.apseshopping.app.context
import com.apseshopping.app.data.session.EncryptedSessionStore
import com.apseshopping.app.data.session.SavedSession
import com.apseshopping.app.data.session.TokenCipher
import java.io.File
import javax.crypto.AEADBadTagException
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** Uses an ordinary AES key: the Android Keystore itself exists only on a device. */
@RunWith(RobolectricTestRunner::class)
class SessionStorageTest {
    private fun key(): SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
    private val session = SavedSession("very-secret-token", buyer)

    @Test
    fun `the cipher restores what it sealed and never repeats itself`() {
        val key = key()
        val cipher = TokenCipher { key }
        val plain = "hello".encodeToByteArray()
        val one = cipher.encrypt(plain)
        assertArrayEquals(plain, cipher.decrypt(one))
        assertFalse(one.contentEquals(cipher.encrypt(plain)))
    }

    @Test
    fun `changed data is refused`() {
        val key = key()
        val cipher = TokenCipher { key }
        val sealed = cipher.encrypt("hello".encodeToByteArray())
        sealed[sealed.size - 1] = (sealed.last() + 1).toByte()
        assertThrows(AEADBadTagException::class.java) { cipher.decrypt(sealed) }
    }

    @Test
    fun `the session survives a restart and is not readable on disk`() {
        val key = key()
        EncryptedSessionStore(context, TokenCipher { key }).write(session)
        assertEquals(session, EncryptedSessionStore(context, TokenCipher { key }).read())
        val stored = context.getSharedPreferences("session", Context.MODE_PRIVATE).all.values.joinToString()
        assertTrue(stored.isNotEmpty())
        assertFalse(stored.contains("very-secret-token") || stored.contains(buyer.email))
    }

    @Test
    fun `a session sealed with a lost key means signed out, not a crash`() {
        val old = key()
        val new = key()
        EncryptedSessionStore(context, TokenCipher { old }).write(session)
        val store = EncryptedSessionStore(context, TokenCipher { new })
        assertNull(store.read())
        assertNull(EncryptedSessionStore(context, TokenCipher { old }).read())
    }

    @Test
    fun `backup rules leave out preferences, databases and files`() {
        for (name in listOf("data_extraction_rules", "backup_rules")) {
            val rules = File("src/main/res/xml/$name.xml").readText()
            for (domain in listOf("sharedpref", "database", "file", "root")) assertTrue("$name $domain", "<exclude domain=\"$domain\" path=\".\" />" in rules)
            assertFalse("<include" in rules)
        }
    }
}
