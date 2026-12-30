package com.apseshopping.app.data.repo

import com.apseshopping.app.data.api.ApseApi
import com.apseshopping.app.data.api.ProductCard
import com.apseshopping.app.data.local.Loaded
import com.apseshopping.app.data.local.ResponseCache
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

class WishlistRepository(
    private val api: ApseApi,
    private val cache: ResponseCache,
    private val catalogue: CatalogueRepository,
) {
    private val _ids = MutableStateFlow<List<String>>(emptyList())
    val ids: StateFlow<List<String>> = _ids.asStateFlow()

    suspend fun refresh(): Loaded<List<String>> =
        cache.personal("wishlist") { api.wishlist() }.map { it.productIds }.also { _ids.value = it.value }

    suspend fun products(): Loaded<List<ProductCard>> {
        val saved = refresh()
        val products = catalogue.byIds(saved.value)
        return products.copy(savedAt = products.savedAt ?: saved.savedAt)
    }

    /** Shows the change at once and takes it back if the server refuses. */
    suspend fun set(productId: String, save: Boolean) {
        val before = _ids.value
        _ids.update { ids -> if (save) listOf(productId) + (ids - productId) else ids - productId }
        try {
            if (save) api.saveToWishlist(productId) else api.removeFromWishlist(productId)
        } catch (e: Exception) {
            _ids.value = before
            throw e
        }
    }

    fun reset() {
        _ids.value = emptyList()
    }
}
