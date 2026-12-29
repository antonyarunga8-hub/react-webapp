package com.apseshopping.app.data.local

import com.apseshopping.app.core.ApiException
import com.apseshopping.app.core.isConnectionProblem
import com.apseshopping.app.data.api.ApseJson
import java.time.Clock
import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlinx.serialization.KSerializer
import kotlinx.serialization.serializer

/** [savedAt] is set only when the server could not be reached and this is an earlier copy. */
data class Loaded<out T>(val value: T, val savedAt: Instant? = null) {
    fun <R> map(change: (T) -> R) = Loaded(change(value), savedAt)
}

/**
 * Network first. An earlier copy is returned only when the server cannot be reached; a refusal
 * (not found, not allowed) is always reported as it is.
 */
class ResponseCache(
    private val dao: CacheDao,
    private val currentUserId: () -> String?,
    private val clock: Clock = Clock.systemUTC(),
) {
    /** Catalogue data that is the same for everyone. */
    suspend inline fun <reified T> shared(key: String, noinline remote: suspend () -> T): Loaded<T> =
        fetch(key, "", ApseJson.serializersModule.serializer(), remote)

    /** Data that belongs to the signed-in person. It is deleted on sign-out. */
    suspend inline fun <reified T> personal(key: String, noinline remote: suspend () -> T): Loaded<T> =
        fetch(key, owner(), ApseJson.serializersModule.serializer(), remote)

    @PublishedApi
    internal fun owner(): String = currentUserId() ?: throw ApiException(401, "unauthenticated", "Sign in to continue.")

    @PublishedApi
    internal suspend fun <T> fetch(key: String, owner: String, type: KSerializer<T>, remote: suspend () -> T): Loaded<T> {
        val fresh = try {
            remote()
        } catch (e: Exception) {
            if (!unreachable(e)) throw e
            val saved = dao.find(key, owner) ?: throw e
            val value = runCatching { ApseJson.decodeFromString(type, saved.json) }.getOrNull() ?: throw e
            return Loaded(value, Instant.ofEpochMilli(saved.savedAt))
        }
        // A sign-out may have happened while waiting; do not write that person's data back.
        if (owner.isEmpty() || owner == currentUserId()) {
            dao.save(CachedResponse(key, owner, ApseJson.encodeToString(type, fresh), clock.millis()))
        }
        return Loaded(fresh)
    }

    suspend fun clearPersonal() = dao.deletePersonal()

    suspend fun prune() = dao.deleteOlderThan(clock.instant().minus(KEEP_DAYS, ChronoUnit.DAYS).toEpochMilli())

    private fun unreachable(e: Exception) = e.isConnectionProblem || (e is ApiException && e.status in 502..504)

    private companion object {
        const val KEEP_DAYS = 30L
    }
}
