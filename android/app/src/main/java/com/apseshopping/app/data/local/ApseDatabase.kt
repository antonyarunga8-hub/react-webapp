package com.apseshopping.app.data.local

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

/** A server response kept for offline reading. [owner] is a user id, or empty for public catalogue data. */
@Entity(tableName = "cached_responses", primaryKeys = ["key", "owner"])
data class CachedResponse(val key: String, val owner: String, val json: String, val savedAt: Long)

@Dao
interface CacheDao {
    @Query("select * from cached_responses where `key` = :key and owner = :owner")
    suspend fun find(key: String, owner: String): CachedResponse?

    @Upsert
    suspend fun save(entry: CachedResponse)

    @Query("delete from cached_responses where owner <> ''")
    suspend fun deletePersonal()

    @Query("delete from cached_responses where savedAt < :before")
    suspend fun deleteOlderThan(before: Long)
}

/** Basket lines of someone who has not signed in. Prices always come from the server. */
@Entity(tableName = "guest_cart")
data class GuestCartLine(@PrimaryKey val variantId: String, val qty: Int, val addedAt: Long)

@Dao
interface GuestCartDao {
    @Query("select * from guest_cart order by addedAt")
    suspend fun all(): List<GuestCartLine>

    @Query("select coalesce(sum(qty), 0) from guest_cart")
    fun count(): Flow<Int>

    @Query("select * from guest_cart where variantId = :variantId")
    suspend fun find(variantId: String): GuestCartLine?

    @Upsert
    suspend fun save(line: GuestCartLine)

    @Query("delete from guest_cart where variantId in (:variantIds)")
    suspend fun delete(variantIds: List<String>)
}

@Database(entities = [CachedResponse::class, GuestCartLine::class], version = 1)
abstract class ApseDatabase : RoomDatabase() {
    abstract fun cache(): CacheDao
    abstract fun guestCart(): GuestCartDao
}
