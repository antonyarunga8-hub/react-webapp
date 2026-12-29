import ApseCore
import SwiftUI

struct ServiceDetailView: View {
    @State private var model: ServiceDetailViewModel
    @State private var date = Date()
    @State private var address = ""
    @State private var notes = ""
    @Environment(AppModel.self) private var app
    @Environment(Navigator.self) private var navigator

    init(slug: String, trade: TradeRepository) { _model = State(initialValue: ServiceDetailViewModel(slug: slug, trade: trade)) }

    var body: some View {
        LoaderView(loader: model.loader) { detail in
            about(detail.service)
            if let booking = model.booking { confirmation(booking) } else { bookingForm }
            if !detail.hours.isEmpty { hours(detail.hours) }
            Section("Reviews") { ReviewList(reviews: detail.reviews) }
        }
        .navigationTitle(model.loader.value?.service.title ?? "Service")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func about(_ service: Service) -> some View {
        Section {
            if service.imageUrl != nil { RemoteImage(reference: service.imageUrl).frame(maxHeight: 220).plainRow() }
            Text(service.title).font(.title2.bold())
            Text([service.vendorName, service.city].compactMap { $0 }.joined(separator: ", "))
            Rating(average: service.ratingAvg, count: service.ratingCount)
            if let money = app.money { LabeledContent("Price", value: service.priceText(money)) }
            LabeledContent("Length", value: "\(service.durationMin) minutes")
            LabeledContent("Cancelling", value: "Up to \(service.cancelWindowHours) hours before")
            Text(service.description)
        }
    }

    private var bookingForm: some View {
        Section("Book a time") {
            DatePicker("Date", selection: $date, in: Date()..., displayedComponents: .date)
                .task(id: CalendarDay(date)) { await model.loadSlots(on: CalendarDay(date)) }
            if model.isLoadingSlots { ProgressView("Looking for free times") }
            if let message = model.slotsError { MessageBanner(text: message) }
            if let slots = model.slots {
                if slots.items.isEmpty { Text("No free times on this day. Try another date.") }
                else { slotPicker(slots) }
            }
            if model.selectedSlot != nil {
                TextField("Address for the visit (if needed)", text: $address, axis: .vertical).textContentType(.fullStreetAddress)
                TextField("Notes for the provider (optional)", text: $notes, axis: .vertical)
                ActionMessages(actions: model.actions)
                Button(app.session.isSignedIn ? "Request this time" : "Sign in to book") {
                    guard app.session.isSignedIn else { navigator.isShowingSignIn = true; return }
                    Task { if await !model.book(address: address, notes: notes) { await model.loadSlots(on: CalendarDay(date)) } }
                }
                .buttonStyle(.primary)
                .disabled(model.actions.isRunning)
            }
        }
    }

    private func slotPicker(_ slots: SlotList) -> some View {
        VStack(alignment: .leading) {
            Text("Times are in \(slots.zone.localizedName(for: .generic, locale: .current) ?? slots.timeZone).").font(.footnote).foregroundStyle(.secondary)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 100))]) {
                ForEach(slots.items) { slot in
                    let isChosen = model.selectedSlot == slot
                    Button(slot.startsAt.time(in: slots.zone)) { model.selectedSlot = slot }
                        .buttonStyle(.bordered)
                        .tint(isChosen ? Color.accentColor : Color.secondary)
                        .fontWeight(isChosen ? .bold : .regular)
                        .accessibilityAddTraits(isChosen ? .isSelected : [])
                }
            }
        }
    }

    private func confirmation(_ booking: Booking) -> some View {
        Section("Request sent") {
            LabeledContent("Booking", value: booking.number)
            LabeledContent("Status") { StatusBadge(status: booking.status) }
            Text("The provider will confirm or decline. You will see their answer in your bookings.")
            Button("View booking") { navigator.show(.account, [.bookings, .booking(booking.id)]) }
        }
    }

    private func hours(_ hours: [ServiceDetail.Hours]) -> some View {
        Section("Opening hours") {
            ForEach(hours, id: \.self) { entry in
                LabeledContent(Calendar.current.weekdaySymbols[entry.weekday % 7], value: "\(entry.opens.prefix(5)) to \(entry.closes.prefix(5))")
            }
        }
    }
}

extension Date {
    func time(in zone: TimeZone) -> String {
        var style = Date.FormatStyle(date: .omitted, time: .shortened)
        style.timeZone = zone
        return formatted(style)
    }
}
