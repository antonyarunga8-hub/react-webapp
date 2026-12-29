package com.apseshopping.app.ui.home

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.R
import com.apseshopping.app.data.api.ProductCard
import com.apseshopping.app.data.repo.HomeData
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalContainer
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.ProductTile
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.nav.Route
import com.apseshopping.app.ui.theme.BrandNight
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

class HomeViewModel(container: AppContainer) : ViewModel() {
    val home = Loader(viewModelScope) { container.catalogue.home() }

    init {
        // Prices depend on the shopping mode, and a reconnection should replace saved data.
        viewModelScope.launch {
            combine(container.mode.channel, container.connectivity.online) { channel, online -> channel to online }.collect { home.refresh() }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(vm: HomeViewModel = containerViewModel { c, _ -> HomeViewModel(c) }) {
    val navigator = LocalNavigator.current
    val state by vm.home.state.collectAsStateWithLifecycle()
    val unread by LocalContainer.current.account.unread.collectAsStateWithLifecycle()
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Image(painterResource(R.drawable.logo), "ApseShopping", Modifier.height(40.dp).semantics { heading() }) },
                actions = {
                    IconButton({ navigator.go(Route.Wishlist) }) { Icon(Icons.Outlined.FavoriteBorder, "Wishlist") }
                    IconButton({ navigator.go(Route.Notifications) }) {
                        BadgedBox({ if (unread > 0) Badge { Text("$unread", Modifier.clearAndSetSemantics {}) } }) {
                            Icon(Icons.Outlined.Notifications, if (unread > 0) "Notifications, $unread unread" else "Notifications")
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = BrandNight, actionIconContentColor = Color.White),
            )
        },
    ) { padding ->
        LoadContent(state, vm.home::refresh, Modifier.padding(padding)) { HomeContent(it) }
    }
}

@Composable
private fun HomeContent(home: HomeData) {
    val navigator = LocalNavigator.current
    LazyColumn(contentPadding = PaddingValues(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        item { SearchBox { navigator.go(Route.Search) } }
        items(home.banners, key = { it.id }) { banner ->
            Panel(Modifier.padding(horizontal = 16.dp)) {
                Text(banner.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                (banner.body ?: banner.excerpt)?.takeIf { it.isNotBlank() }?.let { Text(it) }
            }
        }
        item {
            LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item { AssistChip({ navigator.go(Route.Services) }, { Text("Book a service") }, Modifier.heightIn(min = 48.dp)) }
                item { AssistChip({ navigator.go(Route.Rfqs) }, { Text("Request a quotation") }, Modifier.heightIn(min = 48.dp)) }
                item { AssistChip({ navigator.go(Route.Wholesale) }, { Text("Wholesale") }, Modifier.heightIn(min = 48.dp)) }
            }
        }
        val categories = home.categories.filter { it.products > 0 }
        if (categories.isNotEmpty()) {
            item {
                Header("Categories")
                LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(categories, key = { it.id }) {
                        SuggestionChip({ navigator.go(Route.Products(it.slug, it.name)) }, { Text(it.name) }, Modifier.heightIn(min = 48.dp))
                    }
                }
            }
        }
        if (home.featured.isNotEmpty()) item { Shelf("Featured", home.featured, null) }
        if (home.newest.isNotEmpty()) item { Shelf("New in", home.newest) { navigator.go(Route.Products(title = "All products", sort = "newest")) } }
        if (home.featured.isEmpty() && home.newest.isEmpty()) {
            item {
                MessageState("No products yet", "Products appear here once sellers list them.", Modifier.fillParentMaxHeight(0.5f), Icons.Outlined.Storefront)
            }
        }
    }
}

@Composable
private fun SearchBox(onClick: () -> Unit) {
    Surface(
        onClick,
        Modifier.fillMaxWidth().padding(horizontal = 16.dp).heightIn(min = 52.dp),
        shape = MaterialTheme.shapes.extraLarge,
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Row(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Icon(Icons.Outlined.Search, contentDescription = null)
            Text("Search products", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun Header(title: String, onAll: (() -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp).heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        SectionTitle(title, Modifier.weight(1f))
        if (onAll != null) TextButton(onAll) { Text("See all") }
    }
}

@Composable
private fun Shelf(title: String, products: List<ProductCard>, onAll: (() -> Unit)?) {
    val navigator = LocalNavigator.current
    Header(title, onAll)
    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        items(products, key = { it.id }) { ProductTile(it, Modifier.width(176.dp)) { navigator.go(Route.ProductDetail(it.slug)) } }
    }
}
