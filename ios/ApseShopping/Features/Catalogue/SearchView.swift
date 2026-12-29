import ApseCore
import SwiftUI

struct SearchView: View {
    @State private var results: ProductListViewModel
    @State private var suggestions: SearchSuggestionsModel
    @State private var submitted = ""
    @Environment(AppModel.self) private var app
    @Environment(Navigator.self) private var navigator

    init(catalogue: CatalogueRepository) {
        _results = State(initialValue: ProductListViewModel(catalogue: catalogue, query: ProductQuery()))
        _suggestions = State(initialValue: SearchSuggestionsModel(catalogue: catalogue))
    }

    var body: some View {
        @Bindable var navigator = navigator
        ProductResults(model: results)
            .navigationTitle("Search")
            .searchable(text: $navigator.searchText, placement: .navigationBarDrawer(displayMode: .always), prompt: "Products, brands, services")
            .searchSuggestions { suggestionRows }
            .onSubmit(of: .search) { submitted = navigator.searchText }
            .task(id: navigator.searchText) {
                if navigator.searchText.isEmpty { submitted = "" }
                await suggestions.update(for: navigator.searchText)
            }
            .task(id: SearchKey(text: submitted, channel: app.channel)) {
                results.query.text = submitted
                await results.load(channel: app.channel)
            }
            .onAppear { if submitted != navigator.searchText { submitted = navigator.searchText } } // Opened from a link.
    }

    private struct SearchKey: Hashable { let text: String; let channel: Channel }

    @ViewBuilder private var suggestionRows: some View {
        if let found = suggestions.suggestions, submitted != navigator.searchText {
            ForEach(found.categories) { item in
                Button { navigator.open(.products(title: item.name, query: ProductQuery(category: item.slug))) } label: { Label(item.name, systemImage: "square.grid.2x2") }
            }
            ForEach(found.products) { item in
                Button { navigator.open(.product(item.slug)) } label: { Label(item.name, systemImage: "bag") }
            }
            ForEach(found.services) { item in
                Button { navigator.open(.service(item.slug)) } label: { Label(item.name, systemImage: "calendar") }
            }
        }
    }
}
