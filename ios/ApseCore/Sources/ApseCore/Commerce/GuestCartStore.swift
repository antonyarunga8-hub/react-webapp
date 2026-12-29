import Foundation

/// The basket of someone who has not signed in, kept on the device.
public struct GuestCartStore: Sendable {
    /// The most lines the server accepts in one basket.
    public static let maxLines = 100
    private let file: URL
    public init(file: URL) { self.file = file }

    public func load() -> [CartItem] {
        guard let data = try? Data(contentsOf: file) else { return [] }
        return (try? JSONDecoder().decode([CartItem].self, from: data)) ?? []
    }

    public func save(_ items: [CartItem]) throws {
        guard !items.isEmpty else { try? FileManager.default.removeItem(at: file); return }
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(items).write(to: file, options: .atomic)
    }
}
