import Foundation
import Observation

@MainActor @Observable
public final class TicketsViewModel {
    public let loader: Loader<[TicketSummary]>
    public let actions = ActionRunner()
    private let support: SupportRepository

    public init(support: SupportRepository) {
        self.support = support
        loader = Loader(live: { try await support.tickets() })
    }

    public func open(_ draft: TicketDraft) async -> Bool {
        let done = await actions.run {
            let created = try await support.open(draft)
            actions.notice = "Request \(created.number ?? "") was sent."
        }
        if done { await loader.load() }
        return done
    }
}

@MainActor @Observable
public final class TicketDetailViewModel {
    public let loader: Loader<Ticket>
    public let actions = ActionRunner()
    private let id: String
    private let support: SupportRepository

    public init(id: String, support: SupportRepository) {
        (self.id, self.support) = (id, support)
        loader = Loader(live: { try await support.ticket(id) })
    }

    public func reply(_ text: String) async -> Bool {
        let done = await actions.run { try await support.reply(to: id, text) }
        if done { await loader.load() }
        return done
    }

    public func rate(_ rating: Int) async {
        if await actions.run({ try await support.rate(id, rating: rating, comment: nil) }) { await loader.load() }
    }
}

@MainActor @Observable
public final class VendorOrdersViewModel {
    public private(set) var orders: [VendorOrder] = []
    public private(set) var total = 0
    public private(set) var isLoading = false
    public private(set) var hasLoaded = false
    public private(set) var errorMessage: String?
    public var filter: Status?
    public let actions = ActionRunner()

    private let vendor: VendorRepository
    private var generation = 0
    public init(vendor: VendorRepository) { self.vendor = vendor }

    public var hasMore: Bool { orders.count < total }

    public func load() async { await fetch(more: false) }
    public func loadMore() async { if hasMore, !isLoading { await fetch(more: true) } }

    private func fetch(more: Bool) async {
        generation += 1
        let current = generation
        isLoading = true
        defer { if current == generation { isLoading = false } }
        do {
            let page = try await vendor.orders(status: filter, offset: more ? orders.count : 0)
            guard current == generation else { return }
            let kept = more ? orders : [], known = Set(kept.map(\.id))
            orders = kept + page.items.filter { !known.contains($0.id) }
            total = page.items.isEmpty ? orders.count : page.total ?? orders.count
            (errorMessage, hasLoaded) = (nil, true)
        } catch {
            if current == generation { errorMessage = error.userMessage }
        }
    }

    @discardableResult
    public func run(_ action: FulfilmentAction, on order: VendorOrder, shipment: ShipmentDraft? = nil) async -> Bool {
        let shipment = shipment?.cleaned
        if action == .ship, (shipment?.carrier ?? "").isEmpty {
            actions.errorMessage = "Enter the carrier before marking this as shipped."
            return false
        }
        let done = await actions.run { try await vendor.run(action, on: order.id, shipment: shipment) }
        await load() // Also after a refusal: someone else may have moved the order on.
        return done
    }
}
