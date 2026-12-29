import ApseCore
import SwiftUI

struct ProductListView: View {
    let title: String
    @State private var model: ProductListViewModel
    @Environment(AppModel.self) private var app

    init(title: String, query: ProductQuery, catalogue: CatalogueRepository) {
        self.title = title
        _model = State(initialValue: ProductListViewModel(catalogue: catalogue, query: query))
    }

    var body: some View {
        ProductResults(model: model)
            .navigationTitle(title)
            .task(id: app.channel) { await model.load(channel: app.channel) }
    }
}

/// Results with sorting and filters. Used by categories and by search.
struct ProductResults: View {
    @Bindable var model: ProductListViewModel
    @Environment(AppModel.self) private var app
    @State private var isFiltering = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                SavedNotice(savedAt: model.savedAt)
                if let message = model.errorMessage {
                    MessageBanner(text: message)
                    Button("Try again") { reload() }
                }
                if model.hasLoaded {
                    controls
                    if model.items.isEmpty {
                        ContentUnavailableView("No products found", systemImage: "magnifyingglass", description: Text("Try other words or fewer filters."))
                    }
                    ProductGrid(products: model.items) { await model.loadMore() }
                }
                if model.isLoading || model.isLoadingMore { ProgressView().frame(maxWidth: .infinity).accessibilityLabel("Loading products") }
            }
            .padding()
        }
        .refreshable { await model.load(channel: app.channel) }
        .sheet(isPresented: $isFiltering) {
            if let money = app.money {
                FilterSheet(query: model.query, brands: model.facets?.brands ?? [], money: money) { query in
                    model.query = query
                    reload()
                }
            }
        }
    }

    private var controls: some View {
        ViewThatFits(in: .horizontal) {
            HStack { count; Spacer(); sortMenu; filterButton }
            VStack(alignment: .leading) { count; sortMenu; filterButton }
        }
    }

    private var count: some View {
        Text(model.total == 1 ? "1 product" : "\(model.total) products").font(.subheadline).foregroundStyle(.secondary)
    }

    private var sortMenu: some View {
        Picker("Sort by", selection: Binding(get: { model.query.sort }, set: { model.query.sort = $0; reload() })) {
            ForEach(ProductQuery.Sort.allCases) { Text($0.label).tag($0) }
        }
        .pickerStyle(.menu)
    }

    private var filterButton: some View {
        let active = model.query.activeFilterCount
        return Button { isFiltering = true } label: {
            Label(active == 0 ? "Filter" : "Filter (\(active))", systemImage: "line.3.horizontal.decrease.circle")
        }
        .accessibilityLabel(active == 0 ? "Filter" : "Filter, \(active) active")
    }

    private func reload() { Task { await model.load(channel: app.channel) } }
}

struct FilterSheet: View {
    @State private var query: ProductQuery
    @State private var low: String
    @State private var high: String
    @State private var problem: String?
    let brands: [ProductPage.Facet]
    let money: MoneyFormatter
    let apply: (ProductQuery) -> Void
    @Environment(\.dismiss) private var dismiss

    init(query: ProductQuery, brands: [ProductPage.Facet], money: MoneyFormatter, apply: @escaping (ProductQuery) -> Void) {
        _query = State(initialValue: query)
        _low = State(initialValue: query.minPriceMinor.map { money.editable($0) } ?? "")
        _high = State(initialValue: query.maxPriceMinor.map { money.editable($0) } ?? "")
        (self.brands, self.money, self.apply) = (brands, money, apply)
    }

    var body: some View {
        NavigationStack {
            Form {
                Toggle("In stock only", isOn: $query.inStockOnly)
                Section("Price in \(money.currency)") {
                    TextField("Lowest", text: $low).keyboardType(.decimalPad)
                    TextField("Highest", text: $high).keyboardType(.decimalPad)
                    FieldError(problem)
                }
                Picker("Rating", selection: $query.minRating) {
                    Text("Any").tag(Int?.none)
                    ForEach([4, 3, 2], id: \.self) { Text("\($0) stars and up").tag(Int?.some($0)) }
                }
                if !brands.isEmpty || query.brand != nil {
                    Picker("Brand", selection: $query.brand) {
                        Text("Any").tag(String?.none)
                        ForEach(brands) { Text("\($0.name) (\($0.n))").tag(String?.some($0.slug)) }
                    }
                }
                Button("Clear filters", role: .destructive) {
                    query.clearFilters()
                    (low, high, problem) = ("", "", nil)
                }
            }
            .navigationTitle("Filter")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Show results", action: submit) }
            }
        }
    }

    private func submit() {
        let (from, to) = (low.isEmpty ? nil : money.minorUnits(from: low), high.isEmpty ? nil : money.minorUnits(from: high))
        if (!low.isEmpty && from == nil) || (!high.isEmpty && to == nil) { problem = "Enter prices as numbers."; return }
        if let from, let to, from > to { problem = "The lowest price is above the highest."; return }
        (query.minPriceMinor, query.maxPriceMinor) = (from, to)
        apply(query)
        dismiss()
    }
}
