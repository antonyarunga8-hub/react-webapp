import Foundation

/// Everything that talks to the API, built once and shared by the view models.
public struct Services: Sendable {
    public let client: APIClient
    public let cache: OfflineCache
    public let tokens: any TokenStore
    public let catalogue: CatalogueRepository
    public let shop: ShopRepository
    public let payments: PaymentRepository
    public let account: AccountRepository
    public let trade: TradeRepository
    public let support: SupportRepository
    public let vendor: VendorRepository

    public init(baseURL: URL, transport: any HTTPTransport, tokens: any TokenStore, cache: OfflineCache) {
        let client = APIClient(baseURL: baseURL, transport: transport, tokens: tokens)
        let reader = CachedReader(client: client, cache: cache)
        (self.client, self.cache, self.tokens) = (client, cache, tokens)
        catalogue = CatalogueRepository(reader: reader)
        shop = ShopRepository(reader: reader)
        payments = PaymentRepository(client: client)
        account = AccountRepository(reader: reader)
        trade = TradeRepository(reader: reader)
        support = SupportRepository(client: client)
        vendor = VendorRepository(client: client)
    }
}
