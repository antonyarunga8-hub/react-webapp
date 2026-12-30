package com.apseshopping.app.data.api

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class AppConfig(
    val market: Market,
    val tax: Tax = Tax(),
    val returns: Returns = Returns(),
    val contact: Contact = Contact(),
    @SerialName("payment_methods") val paymentMethods: List<PaymentMethod> = emptyList(),
) {
    @Serializable
    data class Market(
        val currency: String,
        val locale: String,
        val country: String,
        @SerialName("postal_code_pattern") val postalCodePattern: String? = null,
    )

    @Serializable
    data class Tax(val label: String = "Tax", val inclusive: Boolean = true)

    @Serializable
    data class Returns(@SerialName("window_days") val windowDays: Int? = null)

    @Serializable
    data class Contact(val email: String? = null, val phone: String? = null, val address: String? = null)
}

/** [mode] is "offline" (cash), "redirect" (hosted page) or "phone" (prompt sent to a phone number). */
@Serializable
data class PaymentMethod(val key: String, val label: String, val mode: String)

@Serializable
data class ProductCard(
    val id: String,
    val slug: String,
    val name: String,
    val emoji: String? = null,
    val featured: Boolean = false,
    @SerialName("is_demo") val isDemo: Boolean = false,
    @SerialName("rating_avg") val ratingAvg: Double? = null,
    @SerialName("rating_count") val ratingCount: Int = 0,
    @SerialName("category_name") val categoryName: String? = null,
    @SerialName("category_slug") val categorySlug: String? = null,
    @SerialName("brand_name") val brandName: String? = null,
    @SerialName("vendor_name") val vendorName: String? = null,
    @SerialName("image_url") val imageUrl: String? = null,
    @SerialName("default_variant") val defaultVariant: DefaultVariant? = null,
    @SerialName("variant_count") val variantCount: Int = 0,
    val available: Int = 0,
    val wholesale: WholesalePrice? = null,
)

@Serializable
data class DefaultVariant(
    val id: String,
    @SerialName("price_minor") val priceMinor: Long,
    @SerialName("compare_at_minor") val compareAtMinor: Long? = null,
)

@Serializable
data class WholesalePrice(@SerialName("price_minor") val priceMinor: Long, val moq: Int = 1)

@Serializable
data class Facet(val slug: String, val name: String, val n: Int = 0)

@Serializable
data class Facets(val brands: List<Facet> = emptyList(), val categories: List<Facet> = emptyList())

@Serializable
data class ProductPage(val items: List<ProductCard>, val total: Int = 0, val facets: Facets? = null)

@Serializable
data class Product(
    val id: String,
    val slug: String,
    val name: String,
    val emoji: String? = null,
    @SerialName("is_demo") val isDemo: Boolean = false,
    @SerialName("rating_avg") val ratingAvg: Double? = null,
    @SerialName("rating_count") val ratingCount: Int = 0,
    val returnable: Boolean = false,
    @SerialName("retail_enabled") val retailEnabled: Boolean = true,
    @SerialName("wholesale_enabled") val wholesaleEnabled: Boolean = false,
    @SerialName("category_name") val categoryName: String? = null,
    @SerialName("category_slug") val categorySlug: String? = null,
    @SerialName("brand_name") val brandName: String? = null,
    @SerialName("vendor_name") val vendorName: String? = null,
    @SerialName("vendor_city") val vendorCity: String? = null,
    val description: String? = null,
    val specs: List<List<String>> = emptyList(),
    val images: List<ProductImage> = emptyList(),
    val variants: List<Variant> = emptyList(),
    val wholesale: List<VariantWholesale> = emptyList(),
    val reviews: List<Review> = emptyList(),
    val related: List<ProductCard> = emptyList(),
)

/** [origin] says how the picture was made: photograph, uploaded, illustration, generated or legacy. */
@Serializable
data class ProductImage(val url: String, val alt: String = "", val origin: String = "") {
    val originLabel: String?
        get() = when (origin) {
            "illustration" -> "Illustration"
            "generated" -> "Generated image"
            else -> null
        }
}

@Serializable
data class Variant(
    val id: String,
    val sku: String = "",
    val name: String,
    @SerialName("price_minor") val priceMinor: Long,
    @SerialName("compare_at_minor") val compareAtMinor: Long? = null,
    val available: Int = 0,
)

@Serializable
data class VariantWholesale(
    @SerialName("variant_id") val variantId: String,
    @SerialName("price_minor") val priceMinor: Long,
    val moq: Int = 1,
    val tiers: List<Tier> = emptyList(),
) {
    @Serializable
    data class Tier(@SerialName("min_qty") val minQty: Int, @SerialName("price_minor") val priceMinor: Long)
}

@Serializable
data class Review(
    val rating: Int,
    val title: String? = null,
    val body: String = "",
    @SerialName("vendor_reply") val vendorReply: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    val author: String? = null,
)

@Serializable
data class ReviewRequest(val rating: Int, val title: String? = null, val body: String = "")

@Serializable
data class Category(
    val id: String,
    @SerialName("parent_id") val parentId: String? = null,
    val slug: String,
    val name: String,
    val icon: String? = null,
    val description: String? = null,
    val products: Int = 0,
)

@Serializable
data class Suggestion(val slug: String, val name: String)

@Serializable
data class Suggestions(
    val products: List<Suggestion> = emptyList(),
    val categories: List<Suggestion> = emptyList(),
    val services: List<Suggestion> = emptyList(),
) {
    val isEmpty get() = products.isEmpty() && categories.isEmpty() && services.isEmpty()
}

@Serializable
data class ContentItem(
    val id: String,
    val type: String,
    val slug: String,
    val title: String,
    val body: String? = null,
    val excerpt: String? = null,
)

@Serializable
data class Items<T>(val items: List<T> = emptyList(), val total: Int? = null)
