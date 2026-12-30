package com.apseshopping.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.SubcomposeAsyncImage
import com.apseshopping.app.data.api.ProductCard
import com.apseshopping.app.ui.LocalContainer
import com.apseshopping.app.ui.money

/** The product's picture. Without one it shows the listing's own emoji, never a stand-in photo. */
@Composable
fun Picture(url: String?, description: String?, emoji: String?, modifier: Modifier = Modifier, large: Boolean = false) {
    val address = LocalContainer.current.imageUrl(url)
    Box(modifier.background(MaterialTheme.colorScheme.surfaceContainerHigh), contentAlignment = Alignment.Center) {
        if (address == null) {
            NoPicture(emoji, if (description == null) null else "$description. No photo yet.", large)
        } else {
            SubcomposeAsyncImage(
                model = address,
                contentDescription = description,
                modifier = Modifier.fillMaxSize(),
                contentScale = ContentScale.Fit,
                error = { NoPicture(emoji, description?.let { "$it. The photo did not load." }, large) },
            )
        }
    }
}

@Composable
private fun NoPicture(emoji: String?, description: String?, large: Boolean) {
    val semantics = Modifier.clearAndSetSemantics { if (description != null) contentDescription = description }
    Box(Modifier.fillMaxSize().then(semantics), contentAlignment = Alignment.Center) {
        if (emoji.isNullOrBlank()) {
            Icon(Icons.Outlined.Image, contentDescription = null, tint = MaterialTheme.colorScheme.outline)
        } else {
            Text(emoji, fontSize = if (large) 96.sp else 36.sp)
        }
    }
}

@Composable
fun ProductTile(product: ProductCard, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Card(
        onClick,
        modifier.semantics(mergeDescendants = true) {},
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
    ) {
        Picture(product.imageUrl, null, product.emoji, Modifier.fillMaxWidth().aspectRatio(1f))
        Column(Modifier.padding(12.dp), Arrangement.spacedBy(4.dp)) {
            Text(product.name, style = MaterialTheme.typography.bodyMedium, minLines = 2, maxLines = 3, overflow = TextOverflow.Ellipsis)
            val wholesale = product.wholesale
            if (wholesale != null) {
                Text(money(wholesale.priceMinor), fontWeight = FontWeight.SemiBold)
                Quiet("Wholesale, from ${wholesale.moq}")
            } else {
                product.defaultVariant?.let { variant ->
                    val prefix = if (product.variantCount > 1) "From " else ""
                    Text(prefix + money(variant.priceMinor), fontWeight = FontWeight.SemiBold)
                    PreviousPrice(variant.priceMinor, variant.compareAtMinor)
                }
            }
            Rating(product.ratingAvg, product.ratingCount)
            if (product.available <= 0) Text("Out of stock", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.labelLarge)
            if (product.isDemo) Label("Sample listing")
        }
    }
}

@Composable
fun PreviousPrice(price: Long, before: Long?) {
    if (before == null || before <= price) return
    val amount = money(before)
    Text(
        amount,
        Modifier.semantics { contentDescription = "Previous price $amount" },
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textDecoration = TextDecoration.LineThrough,
    )
}
