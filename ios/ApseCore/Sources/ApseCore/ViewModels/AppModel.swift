import Foundation
import Observation

/// The root of the app: configuration, session, cart, wishlist and links waiting to be opened.
@MainActor @Observable
public final class AppModel {
    public let services: Services
    public let session: SessionModel
    public let cart: CartModel
    public let wishlist: WishlistModel
    public let configuration: AppConfiguration
    /// Market rules. Nothing with a price can be shown until these are known.
    public let config: Loader<AppConfig>
    public var pendingLink: DeepLink?
    /// Increases when the signed-in account changes, so account screens start again.
    public private(set) var accountGeneration = 0

    public init(configuration: AppConfiguration, transport: any HTTPTransport, tokens: any TokenStore, storage: URL) {
        let services = Services(baseURL: configuration.apiBaseURL, transport: transport, tokens: tokens,
                                cache: OfflineCache(directory: storage.appendingPathComponent("OfflineCache", isDirectory: true)))
        let session = SessionModel(services: services)
        (self.configuration, self.services, self.session) = (configuration, services, session)
        cart = CartModel(shop: services.shop, store: GuestCartStore(file: storage.appendingPathComponent("guest-cart.json")), isSignedIn: { session.isSignedIn })
        wishlist = WishlistModel(services: services)
        config = Loader { try await services.catalogue.config() }

        session.onSignedIn = { [weak self] in await self?.accountChanged() }
        session.onSignedOut = { [weak self] in self?.accountEnded() }
    }

    public var channel: Channel { cart.channel }
    public var money: MoneyFormatter? { config.value.map(\.money) }
    public var canUseWholesale: Bool { session.user?.wholesale == true }
    public var isVendor: Bool { !(session.user?.vendors.isEmpty ?? true) }

    public func start() async {
        await services.client.setUnauthorizedHandler { [weak session] token in await session?.expire(rejectedToken: token) }
        async let configured: Void = config.load()
        await session.restore()
        if !session.isSignedIn { await cart.refresh() }
        await configured
    }

    /// Picks up anything that failed while the app was offline.
    public func resume() async {
        if config.value == nil || config.savedAt != nil { await config.load() }
        if session.needsRestore { await session.restore() }
        await cart.refresh()
    }

    public func use(_ channel: Channel) async {
        guard channel == .retail || canUseWholesale else { return }
        await cart.use(channel)
    }

    @discardableResult
    public func open(_ url: URL) -> Bool {
        guard let link = DeepLink(url: url, hosts: configuration.linkHosts) else { return false }
        pendingLink = link
        return true
    }

    private func accountChanged() async {
        accountGeneration += 1
        await cart.mergeGuestItems()
        await cart.refresh()
        await wishlist.loadIDs()
    }

    private func accountEnded() {
        accountGeneration += 1
        cart.reset()
        wishlist.reset()
    }
}
