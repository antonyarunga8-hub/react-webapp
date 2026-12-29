package com.apseshopping.app.ui.catalogue

import android.content.Intent
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Favorite
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.BuildConfig
import com.apseshopping.app.data.api.Product
import com.apseshopping.app.data.api.Review
import com.apseshopping.app.data.api.Variant
import com.apseshopping.app.data.api.VariantWholesale
import com.apseshopping.app.data.repo.Channel
import com.apseshopping.app.core.Dates
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalContainer
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Fact
import com.apseshopping.app.ui.components.Label
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.Picture
import com.apseshopping.app.ui.components.PreviousPrice
import com.apseshopping.app.ui.components.ProductTile
import com.apseshopping.app.ui.components.QuantityStepper
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.Rating
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.currentUser
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Route
import com.apseshopping.app.ui.valueOrNull
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/** What can be bought for one variant in the current shopping mode. */
data class Offer(val variant: Variant, val wholesale: VariantWholesale?, val sellable: Boolean) {
    val minimum get() = wholesale?.moq ?: 1
    val inStock get() = variant.available >= minimum
}

fun Product.offer(variantId: String?, channel: Channel): Offer? {
    val variant = variants.find { it.id == variantId } ?: variants.firstOrNull() ?: return null
    if (channel == Channel.RETAIL) return Offer(variant, null, retailEnabled)
    val terms = wholesale.find { it.variantId == variant.id }
    return Offer(variant, terms, terms != null)
}

class ProductViewModel(private val container: AppContainer, private val saved: SavedStateHandle, key: String) : ViewModel() {
    val product = Loader(viewModelScope) { container.catalogue.product(key) }
    val actions = Actions(viewModelScope)
    val channel = container.mode.channel
    val wishlist = container.wishlist.ids
    val variantId = saved.getStateFlow<String?>("variant", null)
    val qty = saved.getStateFlow("qty", 1)

    init {
        viewModelScope.launch {
            // Wholesale terms are part of the response only for verified businesses.
            combine(container.session.user, container.connectivity.online) { user, online -> user?.wholesale to online }
                .collect { product.refresh() }
        }
    }

    fun choose(variant: Variant) {
        saved["variant"] = variant.id
        saved["qty"] = 1
    }

    fun setQty(value: Int) {
        saved["qty"] = value
    }

    fun addToCart(offer: Offer) = actions.run {
        container.cart.add(offer.variant.id, qty.value.coerceAtLeast(offer.minimum))
        actions.say("Added to your cart.")
    }

    fun toggleWishlist(productId: String) = actions.run {
        val save = productId !in wishlist.value
        container.wishlist.set(productId, save)
        actions.say(if (save) "Saved to your wishlist." else "Removed from your wishlist.")
    }
}

@Composable
fun ProductScreen(route: Route.ProductDetail, vm: ProductViewModel = containerViewModel { c, s -> ProductViewModel(c, s, route.key) }) {
    val navigator = LocalNavigator.current
    val context = LocalContext.current
    val state by vm.product.state.collectAsStateWithLifecycle()
    val wishlist by vm.wishlist.collectAsStateWithLifecycle()
    val channel by vm.channel.collectAsStateWithLifecycle()
    val variantId by vm.variantId.collectAsStateWithLifecycle()
    val qty by vm.qty.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val signedIn = currentUser() != null
    val product = state.valueOrNull
    val offer = product?.offer(variantId, channel)

    AppScreen(
        "Product",
        vm.actions,
        buttons = {
            if (product != null) {
                val saved = product.id in wishlist
                IconButton({ if (signedIn) vm.toggleWishlist(product.id) else navigator.go(Route.SignIn()) }) {
                    Icon(if (saved) Icons.Outlined.Favorite else Icons.Outlined.FavoriteBorder, if (saved) "Remove from wishlist" else "Save to wishlist")
                }
                IconButton({
                    val send = Intent(Intent.ACTION_SEND).setType("text/plain")
                        .putExtra(Intent.EXTRA_TEXT, "${product.name}\nhttps://${BuildConfig.APP_LINK_HOST}/product-info/${product.slug}")
                    context.startActivity(Intent.createChooser(send, null))
                }) { Icon(Icons.Outlined.Share, "Share") }
            }
        },
        bottomBar = { if (offer != null) BuyBar(offer, qty.coerceAtLeast(offer.minimum), busy, vm::setQty) { vm.addToCart(offer) } },
    ) { modifier ->
        LoadContent(state, vm.product::refresh, modifier) { ProductContent(it, offer, vm::choose) }
    }
}

@Composable
private fun BuyBar(offer: Offer, qty: Int, busy: Boolean, onQty: (Int) -> Unit, onAdd: () -> Unit) {
    val container = LocalContainer.current
    val count by container.cart.count.collectAsStateWithLifecycle()
    val navigator = LocalNavigator.current
    Surface(tonalElevation = 3.dp, color = MaterialTheme.colorScheme.surfaceContainer) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp), Arrangement.spacedBy(8.dp)) {
            when {
                !offer.sellable -> Text("This product is not sold in this mode.")
                !offer.inStock -> Text("Out of stock", color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.SemiBold)
                else -> Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    QuantityStepper(qty, onQty, min = offer.minimum, max = offer.variant.available)
                    MainButton("Add to cart", busy, modifier = Modifier.weight(1f), onClick = onAdd)
                }
            }
            if (count > 0) {
                androidx.compose.material3.TextButton({ navigator.tab(Route.Cart) }, Modifier.fillMaxWidth()) { Text("View cart ($count)") }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ProductContent(product: Product, offer: Offer?, onVariant: (Variant) -> Unit) {
    ScrollColumn {
        Gallery(product)
        if (product.isDemo) Label("Sample listing. Not a real product.")
        Text(product.name, style = MaterialTheme.typography.headlineSmall)
        Rating(product.ratingAvg, product.ratingCount)
        if (offer != null) Price(offer)
        if (product.variants.size > 1) {
            SectionTitle("Options")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (variant in product.variants) {
                    val name = if (variant.available > 0) variant.name else "${variant.name} (out of stock)"
                    FilterChip(variant.id == offer?.variant?.id, { onVariant(variant) }, { Text(name) })
                }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            product.vendorName?.let { Fact("Sold by", listOfNotNull(it, product.vendorCity).joinToString(", ")) }
            product.brandName?.let { Fact("Brand", it) }
            Fact("Returns", if (product.returnable) returnsText() else "This item cannot be returned")
        }
        if (!product.description.isNullOrBlank()) {
            SectionTitle("About this product")
            Text(product.description)
        }
        val specs = product.specs.filter { it.size >= 2 }
        if (specs.isNotEmpty()) {
            SectionTitle("Specifications")
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { for (row in specs) Fact(row[0], row[1]) }
        }
        Reviews(product.reviews)
        if (product.related.isNotEmpty()) Related(product)
    }
}

@Composable
private fun returnsText(): String {
    val config by LocalContainer.current.catalogue.config.collectAsStateWithLifecycle()
    return config?.returns?.windowDays?.let { "Within $it days of delivery" } ?: "Accepted"
}

@Composable
private fun Price(offer: Offer) {
    val terms = offer.wholesale
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(money(terms?.priceMinor ?: offer.variant.priceMinor), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
        if (terms == null) {
            PreviousPrice(offer.variant.priceMinor, offer.variant.compareAtMinor)
        } else {
            Quiet("Wholesale price each. Minimum ${terms.moq}.")
            for (tier in terms.tiers) Fact("${tier.minQty} or more", money(tier.priceMinor) + " each")
        }
        val available = offer.variant.available
        when {
            available <= 0 -> Text("Out of stock", color = MaterialTheme.colorScheme.error)
            available <= 5 -> Text("Only $available left", color = MaterialTheme.colorScheme.error)
            else -> Text("In stock", color = MaterialTheme.colorScheme.tertiary)
        }
    }
}

@Composable
private fun Gallery(product: Product) {
    if (product.images.isEmpty()) {
        Picture(null, product.name, product.emoji, Modifier.fillMaxWidth().aspectRatio(1.4f), large = true)
        return
    }
    val pager = rememberPagerState { product.images.size }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        HorizontalPager(pager, pageSpacing = 8.dp) { index ->
            val image = product.images[index]
            val label = image.originLabel
            Box {
                Picture(
                    image.url,
                    listOfNotNull(image.alt.ifBlank { product.name }, label).joinToString(". "),
                    product.emoji,
                    Modifier.fillMaxWidth().aspectRatio(1f),
                    large = true,
                )
                if (label != null) Box(Modifier.align(Alignment.BottomStart).padding(12.dp)) { Label(label) }
            }
        }
        if (product.images.size > 1) Quiet("Picture ${pager.currentPage + 1} of ${product.images.size}")
    }
}

@Composable
fun Reviews(reviews: List<Review>) {
    SectionTitle("Reviews")
    if (reviews.isEmpty()) Quiet("No reviews yet.")
    for (review in reviews) {
        Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp)) {
            Text("${review.rating} out of 5" + review.title?.let { ": $it" }.orEmpty(), fontWeight = FontWeight.SemiBold)
            if (review.body.isNotBlank()) Text(review.body)
            Quiet(listOfNotNull(review.author, Dates.date(review.createdAt).ifEmpty { null }).joinToString(", "))
            review.vendorReply?.let { Quiet("Seller's reply: $it") }
            HorizontalDivider(Modifier.padding(top = 8.dp))
        }
    }
}

@Composable
private fun Related(product: Product) {
    val navigator = LocalNavigator.current
    SectionTitle("More in ${product.categoryName ?: "this category"}")
    Row(Modifier.horizontalScroll(rememberScrollState()).height(IntrinsicSize.Min), Arrangement.spacedBy(12.dp)) {
        for (other in product.related) {
            ProductTile(other, Modifier.width(160.dp).fillMaxHeight().heightIn(min = 48.dp)) { navigator.go(Route.ProductDetail(other.slug)) }
        }
    }
}
