package com.apseshopping.app.ui.catalogue

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.apseshopping.app.data.api.Facet
import com.apseshopping.app.data.repo.ProductFilter
import com.apseshopping.app.ui.LocalMoney
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.SwitchRow

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun FilterSheet(filter: ProductFilter, brands: List<Facet>, onDismiss: () -> Unit, onApply: (ProductFilter) -> Unit) {
    val formatter = LocalMoney.current
    fun typed(minor: Long?) = minor?.let { formatter?.editable(it) }.orEmpty()
    var draft by remember { mutableStateOf(filter) }
    var min by remember { mutableStateOf(typed(filter.minMinor)) }
    var max by remember { mutableStateOf(typed(filter.maxMinor)) }
    val minMinor = formatter?.parse(min)
    val maxMinor = formatter?.parse(max)
    val minError = if (min.isNotBlank() && minMinor == null) "Enter an amount." else null
    val maxError = when {
        max.isBlank() -> null
        maxMinor == null -> "Enter an amount."
        minMinor != null && maxMinor < minMinor -> "Must be at least the lowest price."
        else -> null
    }

    ModalBottomSheet(onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        ScrollColumn(Modifier.weight(1f, fill = false), PaddingValues(start = 16.dp, end = 16.dp, bottom = 32.dp)) {
            if (brands.isNotEmpty()) {
                SectionTitle("Brand")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (brand in brands) {
                        val chosen = draft.brand == brand.slug
                        FilterChip(chosen, { draft = draft.copy(brand = if (chosen) null else brand.slug) }, { Text("${brand.name} (${brand.n})") })
                    }
                }
            }
            if (formatter != null) {
                SectionTitle("Price (${formatter.symbol})")
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Field("Lowest", min, { min = it }, Modifier.weight(1f), minError, keyboard = KeyboardType.Decimal, max = 12)
                    Field("Highest", max, { max = it }, Modifier.weight(1f), maxError, keyboard = KeyboardType.Decimal, max = 12)
                }
            }
            SectionTitle("Customer rating")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (stars in listOf(4, 3, 2)) {
                    val chosen = draft.minRating == stars
                    FilterChip(chosen, { draft = draft.copy(minRating = if (chosen) null else stars) }, { Text("$stars stars and up") })
                }
            }
            SwitchRow("In stock only", draft.inStock) { draft = draft.copy(inStock = it) }
            MainButton("Show products", enabled = minError == null && maxError == null, needsNetwork = false) {
                onApply(draft.copy(minMinor = minMinor, maxMinor = maxMinor))
            }
            SecondButton("Clear filters", needsNetwork = false) { onApply(ProductFilter(filter.query, filter.category, sort = filter.sort)) }
        }
    }
}
