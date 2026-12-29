package com.apseshopping.app.data

import com.apseshopping.app.core.ApiException
import com.apseshopping.app.core.NoConnectionException
import com.apseshopping.app.data.local.ResponseCache
import com.apseshopping.app.memoryDatabase
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ResponseCacheTest {
    private val now = Instant.parse("2026-01-02T03:04:05Z")
    private var user: String? = "user-a"
    private val dao = memoryDatabase().cache()
    private val cache = ResponseCache(dao, { user }, Clock.fixed(now, ZoneOffset.UTC))
    private val offline: suspend () -> List<String> = { throw NoConnectionException() }

    @Test
    fun `returns fresh data when the server answers`() = runBlocking {
        val loaded = cache.shared("k") { listOf("a") }
        assertEquals(listOf("a"), loaded.value)
        assertNull(loaded.savedAt)
    }

    @Test
    fun `falls back to the saved copy and says how old it is`() = runBlocking {
        cache.shared("k") { listOf("a") }
        val loaded = cache.shared("k", offline)
        assertEquals(listOf("a"), loaded.value)
        assertEquals(now, loaded.savedAt)
    }

    @Test
    fun `falls back when a gateway is down, but not when the server refuses`() {
        runBlocking { cache.shared("k") { listOf("a") } }
        assertEquals(listOf("a"), runBlocking { cache.shared<List<String>>("k") { throw ApiException(503, "http_503", "") } }.value)
        assertThrows(ApiException::class.java) { runBlocking { cache.shared<List<String>>("k") { throw ApiException(404, "not_found", "") } } }
    }

    @Test
    fun `reports the connection problem when nothing was saved`() {
        assertThrows(NoConnectionException::class.java) { runBlocking { cache.shared("new", offline) } }
    }

    @Test
    fun `one person never sees another's saved data`() {
        runBlocking { cache.personal("orders") { listOf("order of a") } }
        user = "user-b"
        assertThrows(NoConnectionException::class.java) { runBlocking { cache.personal("orders", offline) } }
    }

    @Test
    fun `sign-out removes personal data and keeps the catalogue`() {
        runBlocking {
            cache.personal("orders") { listOf("order") }
            cache.shared("products") { listOf("product") }
            cache.clearPersonal()
            assertEquals(listOf("product"), cache.shared("products", offline).value)
        }
        assertThrows(NoConnectionException::class.java) { runBlocking { cache.personal("orders", offline) } }
    }

    @Test
    fun `an answer that arrives after sign-out is not saved`() = runBlocking {
        cache.personal("orders") {
            user = null
            listOf("late order")
        }
        assertNull(dao.find("orders", "user-a"))
    }

    @Test
    fun `personal data needs someone signed in`() {
        user = null
        assertThrows(ApiException::class.java) { runBlocking { cache.personal("orders") { listOf("x") } } }
    }
}
