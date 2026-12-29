import ApseCore
import SwiftUI

struct AddressFields: View {
    @Binding var draft: AddressDraft
    let fields: [String: String]

    var body: some View {
        field("Full name", text: $draft.name, key: "name").textContentType(.name)
        field("Phone", text: $draft.phone, key: "phone").textContentType(.telephoneNumber).keyboardType(.phonePad)
        field("Street address", text: $draft.line1, key: "line1").textContentType(.streetAddressLine1)
        field("Flat, building (optional)", text: $draft.line2.orEmpty, key: "line2").textContentType(.streetAddressLine2)
        field("City", text: $draft.city, key: "city").textContentType(.addressCity)
        field("State or region", text: $draft.region.orEmpty, key: "region").textContentType(.addressState)
        field("Postal code", text: $draft.postalCode, key: "postal_code").textContentType(.postalCode)
        Picker("Country", selection: $draft.country) {
            ForEach(Self.countries, id: \.code) { Text($0.name).tag($0.code) }
        }
        FieldError(fields["country"])
    }

    private func field(_ title: String, text: Binding<String>, key: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            TextField(title, text: text)
            FieldError(fields[key])
        }
    }

    private static let countries: [(code: String, name: String)] = Locale.Region.isoRegions
        .filter { $0.identifier.count == 2 && $0.identifier.allSatisfy(\.isLetter) }
        .map { ($0.identifier, Locale.current.localizedString(forRegionCode: $0.identifier) ?? $0.identifier) }
        .sorted { $0.1.localizedCompare($1.1) == .orderedAscending }
}
