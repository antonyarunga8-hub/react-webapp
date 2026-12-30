package com.apseshopping.app.ui.catalogue

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.ProductTile
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.nav.Route

class WishlistViewModel(container: AppContainer) : ViewModel() {
    val products = Loader(viewModelScope) { container.wishlist.products() }
}

@Composable
fun WishlistScreen() = RequireSignIn("Wishlist") {
    val vm = containerViewModel { c, _ -> WishlistViewModel(c) }
    val navigator = LocalNavigator.current
    val state by vm.products.state.collectAsStateWithLifecycle()
    OnShown { vm.products.refresh() }
    AppScreen("Wishlist") { modifier ->
        LoadContent(state, vm.products::refresh, modifier) { products ->
            if (products.isEmpty()) {
                MessageState("Your wishlist is empty", "Tap the heart on a product to keep it here.", icon = Icons.Outlined.FavoriteBorder)
            } else {
                LazyVerticalGrid(
                    GridCells.Adaptive(160.dp),
                    contentPadding = PaddingValues(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(products, key = { it.id }) { ProductTile(it) { navigator.go(Route.ProductDetail(it.slug)) } }
                }
            }
        }
    }
}
