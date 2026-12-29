// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "ApseCore",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "ApseCore", targets: ["ApseCore"])],
    targets: [
        .target(name: "ApseCore"),
        .testTarget(name: "ApseCoreTests", dependencies: ["ApseCore"], resources: [.copy("Fixtures")]),
    ],
    swiftLanguageModes: [.v6]
)
