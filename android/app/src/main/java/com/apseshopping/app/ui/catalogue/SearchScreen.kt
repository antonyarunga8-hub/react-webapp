package com.apseshopping.app.ui.catalogue

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.data.api.Suggestion
import com.apseshopping.app.data.api.Suggestions
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.NavRow
import com.apseshopping.app.ui.components.OfflineNotice
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.nav.Route
import java.io.IOException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.mapLatest
import kotlinx.coroutines.flow.stateIn

class SearchViewModel(container: AppContainer, private val saved: SavedStateHandle) : ViewModel() {
    val query = saved.getStateFlow("query", "")

    /** Waits for a pause in typing. Suggestions are a help, so a failure simply shows none. */
    @OptIn(ExperimentalCoroutinesApi::class)
    val suggestions = query.mapLatest { text ->
        if (text.isBlank()) return@mapLatest Suggestions()
        delay(250)
        try {
            container.catalogue.suggestions(text.trim())
        } catch (_: IOException) {
            Suggestions()
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Suggestions())

    fun type(text: String) {
        saved["query"] = text.take(100)
    }
}

@Composable
fun SearchScreen(vm: SearchViewModel = containerViewModel { c, saved -> SearchViewModel(c, saved) }) {
    val navigator = LocalNavigator.current
    val query by vm.query.collectAsStateWithLifecycle()
    val suggestions by vm.suggestions.collectAsStateWithLifecycle()
    val focus = remember { FocusRequester() }
    fun search() {
        if (query.isNotBlank()) navigator.go(Route.Products(query = query.trim()))
    }
    LaunchedEffect(Unit) { focus.requestFocus() }

    AppScreen("Search") { modifier ->
        Column(modifier) {
            OfflineNotice(null)
            OutlinedTextField(
                query,
                vm::type,
                Modifier.fillMaxWidth().padding(16.dp).focusRequester(focus),
                label = { Text("Search products") },
                singleLine = true,
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                trailingIcon = { if (query.isNotEmpty()) IconButton({ vm.type("") }) { Icon(Icons.Outlined.Close, "Clear search") } },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { search() }),
            )
            LazyColumn {
                if (query.isNotBlank()) item { NavRow("Search for “${query.trim()}”", Icons.Outlined.Search, onClick = ::search) }
                group("Products", suggestions.products) { navigator.go(Route.ProductDetail(it.slug)) }
                group("Categories", suggestions.categories) { navigator.go(Route.Products(it.slug, it.name)) }
                group("Services", suggestions.services) { navigator.go(Route.ServiceDetail(it.slug)) }
            }
        }
    }
}

private fun LazyListScope.group(title: String, items: List<Suggestion>, onClick: (Suggestion) -> Unit) {
    if (items.isEmpty()) return
    item { SectionTitle(title, Modifier.padding(start = 16.dp, top = 16.dp)) }
    items(items) { NavRow(it.name) { onClick(it) } }
}
