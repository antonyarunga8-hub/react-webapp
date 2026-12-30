package com.apseshopping.app.ui.catalogue

import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Category
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.data.api.Category
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.NavRow
import com.apseshopping.app.ui.components.count
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.nav.Route

class CategoriesViewModel(container: AppContainer) : ViewModel() {
    val categories = Loader(viewModelScope) { container.catalogue.categories() }
}

/** Parents first, each followed by its own children. */
fun inTreeOrder(all: List<Category>): List<Category> {
    val ids = all.map { it.id }.toSet()
    val children = all.groupBy { it.parentId?.takeIf(ids::contains) }
    fun below(parent: String?): List<Category> = children[parent].orEmpty().flatMap { listOf(it) + below(it.id) }
    return below(null)
}

@Composable
fun CategoriesScreen(vm: CategoriesViewModel = containerViewModel { c, _ -> CategoriesViewModel(c) }) {
    val navigator = LocalNavigator.current
    val state by vm.categories.state.collectAsStateWithLifecycle()
    OnShown { vm.categories.refresh() }
    AppScreen(
        "Categories",
        showBack = false,
        buttons = { IconButton({ navigator.go(Route.Search) }) { Icon(Icons.Outlined.Search, "Search") } },
    ) { modifier ->
        LoadContent(state, vm.categories::refresh, modifier) { categories ->
            if (categories.isEmpty()) {
                MessageState("No categories yet", "They appear here once the shop adds them.", icon = Icons.Outlined.Category)
            } else {
                LazyColumn {
                    item { NavRow("All products") { navigator.go(Route.Products(title = "All products")) } }
                    items(inTreeOrder(categories), key = { it.id }) {
                        val name = if (it.parentId == null) it.name else "   ${it.name}"
                        NavRow(name, detail = count(it.products, "product")) { navigator.go(Route.Products(it.slug, it.name)) }
                    }
                }
            }
        }
    }
}
