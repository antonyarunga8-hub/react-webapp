import Foundation
import Observation

@MainActor @Observable
public final class ServiceDetailViewModel {
    public let loader: Loader<ServiceDetail>
    public let actions = ActionRunner()
    public private(set) var slots: SlotList?
    public private(set) var isLoadingSlots = false
    public private(set) var slotsError: String?
    public var selectedSlot: SlotList.Slot?
    public private(set) var booking: Booking?

    private let slug: String
    private let trade: TradeRepository
    private var generation = 0

    public init(slug: String, trade: TradeRepository) {
        (self.slug, self.trade) = (slug, trade)
        loader = Loader { try await trade.service(slug) }
    }

    public func loadSlots(on day: CalendarDay) async {
        generation += 1
        let current = generation
        (isLoadingSlots, slots, selectedSlot, slotsError) = (true, nil, nil, nil)
        defer { if current == generation { isLoadingSlots = false } }
        do {
            let found = try await trade.slots(service: slug, on: day)
            if current == generation { slots = found }
        } catch {
            if current == generation { slotsError = error.userMessage }
        }
    }

    @discardableResult
    public func book(address: String, notes: String) async -> Bool {
        guard let slot = selectedSlot else { return false }
        return await actions.run {
            booking = try await trade.book(service: slug, slot: slot, address: address.isEmpty ? nil : address, notes: notes.isEmpty ? nil : notes)
        }
    }
}

@MainActor @Observable
public final class BookingDetailViewModel {
    public let loader: Loader<Booking>
    public let actions = ActionRunner()
    private let id: String
    private let trade: TradeRepository

    public init(id: String, trade: TradeRepository) {
        (self.id, self.trade) = (id, trade)
        loader = Loader(live: { try await trade.booking(id) })
    }

    @discardableResult public func cancel() async -> Bool { await change { try await self.trade.cancelBooking(self.id) } }
    @discardableResult public func send(_ text: String) async -> Bool { await change { try await self.trade.messageBooking(self.id, text) } }
    @discardableResult public func review(rating: Int, body: String) async -> Bool {
        await change {
            try await self.trade.reviewBooking(self.id, rating: rating, title: nil, body: body)
            self.actions.notice = "Thank you. Your review will appear once it has been checked."
        }
    }

    private func change(_ work: @MainActor () async throws -> Void) async -> Bool {
        let done = await actions.run(work)
        if done { await loader.load() }
        return done
    }
}

@MainActor @Observable
public final class RFQFormViewModel {
    public var draft = RFQDraft()
    public var targetPrice = ""
    public let actions = ActionRunner()
    public private(set) var createdID: String?
    private let trade: TradeRepository
    private let money: MoneyFormatter

    public init(trade: TradeRepository, money: MoneyFormatter, user: User?) {
        (self.trade, self.money) = (trade, money)
        draft.contact = .init(name: user?.name ?? "", phone: user?.phone ?? "")
    }

    public var canSubmit: Bool {
        func length(_ text: String) -> Int { text.trimmingCharacters(in: .whitespacesAndNewlines).count }
        return !actions.isRunning && length(draft.title) >= 3 && length(draft.description) >= 5 && draft.qty >= 1
            && length(draft.unit) > 0 && length(draft.contact.name) > 0 && length(draft.contact.phone) > 0
    }

    @discardableResult
    public func submit() async -> Bool {
        await actions.run {
            var request = draft
            if !targetPrice.trimmingCharacters(in: .whitespaces).isEmpty {
                guard let minor = money.minorUnits(from: targetPrice) else { throw InputProblem("Enter the target price as a number, for example \(money.string(150_00)).") }
                request.targetUnitMinor = minor
            }
            createdID = try await trade.createRequest(request).id
        }
    }
}

public struct InputProblem: LocalizedError, Sendable {
    public let errorDescription: String?
    public init(_ message: String) { errorDescription = message }
}

@MainActor @Observable
public final class RFQDetailViewModel {
    public let loader: Loader<RFQDetail>
    public let actions = ActionRunner()
    private let id: String
    private let trade: TradeRepository
    private let money: MoneyFormatter

    public init(id: String, trade: TradeRepository, money: MoneyFormatter) {
        (self.id, self.trade, self.money) = (id, trade, money)
        loader = Loader { try await trade.request(id) }
    }

    @discardableResult public func accept(_ quote: Quotation) async -> Bool {
        await change {
            let accepted = try await self.trade.accept(quotation: quote.id)
            self.actions.notice = "Offer accepted. Invoice \(accepted.number) is ready to pay."
        }
    }
    @discardableResult public func send(_ text: String, to vendorID: String) async -> Bool {
        await change { try await self.trade.message(request: self.requestID, vendorID: vendorID, text) }
    }
    @discardableResult public func confirmDelivery() async -> Bool { await change { try await self.trade.confirmDelivery(request: self.requestID) } }
    @discardableResult public func withdraw() async -> Bool { await change { try await self.trade.withdraw(request: self.requestID) } }

    @discardableResult
    public func counter(_ quote: Quotation, unitPrice: String, quantity: Int, notes: String, validUntil: CalendarDay) async -> Bool {
        await change {
            guard let unit = self.money.minorUnits(from: unitPrice) else { throw InputProblem("Enter your price per unit as a number.") }
            let offer = CounterOffer(vendorId: quote.vendorId, unitMinor: unit, qty: quantity, shippingMinor: quote.shippingMinor,
                                     notes: notes.isEmpty ? nil : notes, validUntil: validUntil)
            try await self.trade.counter(request: self.requestID, offer)
            self.actions.notice = "Your counter-offer was sent."
        }
    }

    /// The screen may have been opened by number; the server's id is used once known.
    private var requestID: String { loader.value?.id ?? id }

    private func change(_ work: @MainActor () async throws -> Void) async -> Bool {
        let done = await actions.run(work)
        if done { await loader.load() }
        return done
    }
}
