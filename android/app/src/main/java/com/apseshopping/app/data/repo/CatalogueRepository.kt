package com.apseshopping.app.data.repo

import com.apseshopping.app.data.api.AppConfig
import com.apseshopping.app.data.api.ApseApi
import com.apseshopping.app.data.api.Category
import com.apseshopping.app.data.api.ContentItem
import com.apseshopping.app.data.api.Product
import com.apseshopping.app.data.api.ProductCard
import com.apseshopping.app.data.api.ProductPage
import com.apseshopping.app.data.api.ReviewRequest
import com.apseshopping.app.data.api.Suggestions
import com.apseshopping.app.data.local.Loaded
import com.apseshopping.app.data.local.ResponseCache
import com.apseshopping.app.data.session.SessionManager
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class SortOrder(val key: String, val label: String) {
    RELEVANCE("relevance", "Best match"),
    NEWEST("newest", "Newest"),
    PRICE_LOW("price_asc", "Price: low to high"),
    PRICE_HIGH("price_desc", "Price: high to low"),
    RATING("rating", "Customer rating"),
}

data class ProductFilter(
    val query: String = "",
    val category: String? = null,
    val brand: String? = null,
    val minMinor: Long? = null,
    val maxMinor: Long? = null,
    val inStock: Boolean = false,
    val minRating: Int? = null,
    val sort: SortOrder = SortOrder.RELEVANCE,
) {
    val activeCount get() = listOf(brand, minMinor, maxMinor, minRating, true.takeIf { inStock }).count { it != null }
}

data class HomeData(
    val banners: List<ContentItem>,
    val categories: List<Category>,
    val featured: List<ProductCard>,
    val newest: List<ProductCard>,
)

class CatalogueRepository(
    private val api: ApseApi,
    private val cache: ResponseCache,
    private val mode: ShoppingMode,
    private val session: SessionManager,
) {
    private val _config = MutableStateFlow<AppConfig?>(null)

    /** Null until the first successful load. Prices cannot be shown without it. */
    val config: StateFlow<AppConfig?> = _config.asStateFlow()

    suspend fun loadConfig(): AppConfig = cache.shared("config") { api.config() }.value.also { _config.value = it }

    suspend fun home(): Loaded<HomeData> = coroutineScope {
        val config = async { loadConfig() }
        val banners = async { cache.shared("banners") { api.content("announcement,banner") } }
        val categories = async { categories() }
        val featured = async { products("home-featured", mapOf("featured" to "true", "limit" to "12")) }
        val newest = async { products("home-new", mapOf("sort" to "newest", "limit" to "12")) }
        config.await()
        val parts = listOf(banners.await(), categories.await(), featured.await(), newest.await())
        Loaded(
            HomeData(banners.await().value.items, categories.await().value, featured.await().value.items, newest.await().value.items),
            savedAt = parts.mapNotNull { it.savedAt }.minOrNull(),
        )
    }

    suspend fun categories(): Loaded<List<Category>> =
        cache.shared("categories") { api.categories() }.map { it.items }

    suspend fun search(filter: ProductFilter, offset: Int): Loaded<ProductPage> {
        val query = buildMap {
            put("limit", PAGE.toString())
            put("offset", offset.toString())
            put("sort", filter.sort.key)
            filter.query.trim().take(100).takeIf { it.isNotEmpty() }?.let { put("q", it) }
            filter.category?.let { put("category", it) }
            filter.brand?.let { put("brand", it) }
            filter.minMinor?.let { put("min", it.toString()) }
            filter.maxMinor?.let { put("max", it.toString()) }
            filter.minRating?.let { put("rating", it.toString()) }
            if (filter.inStock) put("in_stock", "true")
        }
        return products("products:${query.toSortedMap()}", query)
    }

    suspend fun byIds(ids: List<String>): Loaded<List<ProductCard>> {
        if (ids.isEmpty()) return Loaded(emptyList())
        val pages = ids.chunked(50).map { chunk ->
            products("ids:${chunk.sorted()}", mapOf("ids" to chunk.joinToString(","), "limit" to "100"))
        }
        val order = ids.withIndex().associate { it.value to it.index }
        return Loaded(pages.flatMap { it.value.items }.sortedBy { order[it.id] }, pages.mapNotNull { it.savedAt }.minOrNull())
    }

    suspend fun product(key: String): Loaded<Product> {
        // A verified business sees wholesale prices here, so its copy belongs to that person.
        return if (session.user.value?.wholesale == true) {
            cache.personal("product:$key") { api.product(key) }
        } else {
            cache.shared("product:$key") { api.product(key) }
        }
    }

    suspend fun suggestions(query: String): Suggestions = api.suggestions(query.take(60))

    suspend fun review(productId: String, review: ReviewRequest) = api.reviewProduct(productId, review)

    private suspend fun products(key: String, query: Map<String, String>): Loaded<ProductPage> =
        if (mode.current == Channel.WHOLESALE) {
            cache.personal("wholesale:$key") { api.products(query + ("channel" to "wholesale")) }
        } else {
            cache.shared(key) { api.products(query) }
        }

    companion object {
        const val PAGE = 24
    }
}
