import ApseCore
import SwiftUI

struct ServicesView: View {
    private let trade: TradeRepository
    @State private var text = ""
    @State private var submitted = ""

    init(trade: TradeRepository) { self.trade = trade }

    var body: some View {
        ServiceResults(text: submitted, trade: trade)
            .id(submitted) // A new search starts from a clean list.
            .navigationTitle("Services")
            .searchable(text: $text, prompt: "Search services")
            .onSubmit(of: .search) { submitted = text }
            .onChange(of: text) { if text.isEmpty { submitted = "" } }
    }
}

private struct ServiceResults: View {
    @State private var loader: Loader<Page<Service>>

    init(text: String, trade: TradeRepository) {
        _loader = State(initialValue: Loader { try await trade.services(text: text) })
    }

    var body: some View {
        LoaderView(loader: loader) { page in
            if page.items.isEmpty { EmptyRow(title: "No services found", icon: "calendar", message: "Services you can book will appear here.") }
            ForEach(page.items) { service in
                NavigationLink(value: Route.service(service.slug)) { ServiceRow(service: service) }
            }
        }
    }
}

private struct ServiceRow: View {
    let service: Service
    @Environment(AppModel.self) private var app

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(service.title).font(.headline)
            Text([service.vendorName, service.city].compactMap { $0 }.joined(separator: ", ")).font(.subheadline).foregroundStyle(.secondary)
            if let money = app.money { Text("\(service.priceText(money)), \(service.durationMin) min").font(.subheadline) }
            Rating(average: service.ratingAvg, count: service.ratingCount)
        }
        .accessibilityElement(children: .combine)
    }
}
