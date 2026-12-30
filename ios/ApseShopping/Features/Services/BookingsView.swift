import ApseCore
import SwiftUI

struct BookingsView: View {
    @State private var loader: Loader<[Booking]>
    init(trade: TradeRepository) { _loader = State(initialValue: Loader { try await trade.bookings() }) }

    var body: some View {
        LoaderView(loader: loader) { bookings in
            if bookings.isEmpty { EmptyRow(title: "No bookings", icon: "calendar", message: "Services you book will appear here.") }
            ForEach(bookings) { booking in
                NavigationLink(value: Route.booking(booking.id)) {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack { Text(booking.serviceTitle ?? booking.number).font(.headline); Spacer(); StatusBadge(status: booking.status) }
                        Text(booking.startsAt.formatted(date: .complete, time: .shortened)).font(.subheadline)
                        if let vendor = booking.vendorName { Text(vendor).font(.subheadline).foregroundStyle(.secondary) }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .navigationTitle("Bookings")
    }
}

struct BookingDetailView: View {
    @State private var model: BookingDetailViewModel
    @State private var isConfirmingCancel = false
    @State private var isReviewing = false

    init(id: String, trade: TradeRepository) { _model = State(initialValue: BookingDetailViewModel(id: id, trade: trade)) }

    var body: some View {
        LoaderView(loader: model.loader) { booking in
            ActionMessages(actions: model.actions).plainRow()
            Section {
                LabeledContent("Status") { StatusBadge(status: booking.status) }
                LabeledContent("When", value: booking.startsAt.formatted(date: .abbreviated, time: .shortened))
                LabeledContent("Price") {
                    if let price = booking.priceMinor { Price(price, currency: booking.currency) } else { Text("To be agreed") }
                }
                if let address = booking.address { LabeledContent("Address", value: address) }
                if let notes = booking.notes { LabeledContent("Notes", value: notes) }
            }
            Section("Messages") {
                ForEach(booking.messages ?? []) { MessageRow(sender: $0.fromCustomer ? "You" : "Provider", text: $0.body, at: $0.at) }
                MessageComposer(prompt: "Message the provider", isSending: model.actions.isRunning) { await model.send($0) }
            }
            Section {
                if booking.status == "completed" { Button("Write a review") { isReviewing = true } }
                // The booking itself does not carry its cancellation window, so the server decides.
                if ["requested", "confirmed"].contains(booking.status.rawValue) {
                    Button("Cancel booking", role: .destructive) { isConfirmingCancel = true }.disabled(model.actions.isRunning)
                }
            }
        }
        .navigationTitle(model.loader.value?.number ?? "Booking")
        .confirmationDialog("Cancel this booking?", isPresented: $isConfirmingCancel, titleVisibility: .visible) {
            Button("Cancel booking", role: .destructive) { Task { await model.cancel() } }
            Button("Keep booking", role: .cancel) {}
        }
        .sheet(isPresented: $isReviewing) {
            ReviewSheet(subject: "Your visit", runner: model.actions) { rating, _, text in await model.review(rating: rating, body: text) }
        }
    }
}
