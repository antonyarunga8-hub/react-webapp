package com.apseshopping.app.ui.catalogue

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.SearchOff
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.data.api.Facet
import com.apseshopping.app.data.repo.CatalogueRepository
import com.apseshopping.app.data.repo.ProductFilter
import com.apseshopping.app.data.repo.SortOrder
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.Page
import com.apseshopping.app.ui.Pager
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.ErrorState
import com.apseshopping.app.ui.components.LoadingBox
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.OfflineNotice
import com.apseshopping.app.ui.components.PageFooter
import com.apseshopping.app.ui.components.ProductTile
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.count
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.nav.Route
import java.io.IOException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

class ProductsViewModel(private val container: AppContainer, route: Route.Products) : ViewModel() {
    private val _filter = MutableStateFlow(
        ProductFilter(
            query = route.query,
            category = route.category,
            sort = SortOrder.entries.find { it.key == route.sort } ?: SortOrder.RELEVANCE,
        ),
    )
    val filter = _filter.asStateFlow()

    private val _brands = MutableStateFlow<List<Facet>>(emptyList())
    val brands = _brands.asStateFlow()

    private val _title = MutableStateFlow(route.title ?: route.query.ifBlank { null })
    val title = _title.asStateFlow()

    val pager = Pager(viewModelScope, CatalogueRepository.PAGE, id = { it.id }) { offset ->
        val used = _filter.value
        container.catalogue.search(used, offset).map { page ->
            // Choosing a brand narrows the server's list to that brand, so keep the full list for switching.
            if (used.brand == null) page.facets?.let { _brands.value = it.brands }
            Page(page.items, page.total)
        }
    }

    init {
        viewModelScope.launch { combine(_filter, container.mode.channel) { f, c -> f to c }.collect { pager.refresh() } }
        if (_title.value == null && route.category != null) viewModelScope.launch { findTitle(route.category) }
    }

    fun change(filter: ProductFilter) {
        _filter.value = filter
    }

    /** A web link carries only the category's address name. */
    private suspend fun findTitle(slug: String) {
        try {
            _title.value = container.catalogue.categories().value.find { it.slug == slug }?.name
        } catch (_: IOException) {
        }
    }
}

@Composable
fun ProductsScreen(route: Route.Products, vm: ProductsViewModel = containerViewModel { c, _ -> ProductsViewModel(c, route) }) {
    val navigator = LocalNavigator.current
    val page by vm.pager.state.collectAsStateWithLifecycle()
    val filter by vm.filter.collectAsStateWithLifecycle()
    val brands by vm.brands.collectAsStateWithLifecycle()
    val title by vm.title.collectAsStateWithLifecycle()
    var filtering by rememberSaveable { mutableStateOf(false) }

    AppScreen(
        title ?: "Products",
        buttons = { IconButton({ navigator.go(Route.Search) }) { Icon(Icons.Outlined.Search, "Search") } },
    ) { modifier ->
        Column(modifier) {
            OfflineNotice(page.savedAt)
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp).heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                Quiet(page.total?.let { count(it, "product") }.orEmpty(), Modifier.weight(1f))
                SortMenu(filter.sort) { vm.change(filter.copy(sort = it)) }
                TextButton({ filtering = true }) { Text(if (filter.activeCount == 0) "Filter" else "Filter (${filter.activeCount})") }
            }
            val error = page.error
            when {
                page.items.isEmpty() && page.loading -> LoadingBox()
                page.items.isEmpty() && error != null -> ErrorState(error, onRetry = vm.pager::refresh)
                page.items.isEmpty() -> MessageState(
                    "Nothing found",
                    if (filter.activeCount > 0) "No products match these filters." else "There are no products here right now.",
                    icon = Icons.Outlined.SearchOff,
                    actionLabel = if (filter.activeCount > 0) "Clear filters" else null,
                    onAction = { vm.change(ProductFilter(filter.query, filter.category, sort = filter.sort)) },
                )
                else -> LazyVerticalGrid(
                    GridCells.Adaptive(160.dp),
                    contentPadding = PaddingValues(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(page.items, key = { it.id }) { ProductTile(it) { navigator.go(Route.ProductDetail(it.slug)) } }
                    if (!page.finished) {
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            if (error == null) LaunchedEffect(page.items.size) { vm.pager.more() }
                            PageFooter(page.loading, error, vm.pager::more)
                        }
                    }
                }
            }
        }
    }
    if (filtering) {
        FilterSheet(filter, brands, onDismiss = { filtering = false }) {
            filtering = false
            vm.change(it)
        }
    }
}

@Composable
private fun SortMenu(selected: SortOrder, onSelect: (SortOrder) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        TextButton({ open = true }) { Text("Sort: ${selected.label}") }
        DropdownMenu(open, { open = false }) {
            for (order in SortOrder.entries) {
                DropdownMenuItem({ Text(order.label) }, {
                    open = false
                    onSelect(order)
                })
            }
        }
    }
}
