package com.apseshopping.app.ui.checkout

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.apseshopping.app.data.api.AddressInput
import com.apseshopping.app.data.api.AppConfig
import com.apseshopping.app.data.api.User
import com.apseshopping.app.ui.components.Field
import kotlinx.serialization.Serializable

/** What has been typed so far. [errors] is keyed by field name, and holds both local and server messages. */
@Serializable
data class AddressDraft(
    val label: String = "",
    val name: String = "",
    val phone: String = "",
    val line1: String = "",
    val line2: String = "",
    val city: String = "",
    val region: String = "",
    val postalCode: String = "",
) {
    fun toInput(country: String) = AddressInput(
        label = label.clean(), name = name.trim(), phone = phone.trim(), line1 = line1.trim(), line2 = line2.clean(),
        city = city.trim(), region = region.clean(), postalCode = postalCode.trim(), country = country,
    )

    /** The same basic checks the server makes, so mistakes show before sending. The server has the final word. */
    fun check(market: AppConfig.Market): Map<String, String> = buildMap {
        if (name.isBlank()) put("name", "Enter the name of the person receiving this.")
        if (!PHONE.matches(phone.trim())) put("phone", "Enter a valid phone number.")
        if (line1.trim().length < 3) put("line1", "Enter the house number and street.")
        if (city.isBlank()) put("city", "Enter the city or town.")
        val pattern = market.postalCodePattern?.let { runCatching { Regex(it) }.getOrNull() }
        val code = postalCode.trim()
        if (code.length !in 2..12 || pattern?.containsMatchIn(code) == false) put("postal_code", "Enter a valid postal code.")
    }

    private fun String.clean() = trim().ifEmpty { null }

    companion object {
        private val PHONE = Regex("\\+?[0-9 ()-]{7,20}")
        fun of(user: User?) = AddressDraft(name = user?.name.orEmpty(), phone = user?.phone.orEmpty())
    }
}

@Composable
fun AddressForm(draft: AddressDraft, errors: Map<String, String>, onChange: (AddressDraft) -> Unit) {
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
        Field("Full name", draft.name, { onChange(draft.copy(name = it)) }, error = errors["name"], max = 120)
        Field("Phone number", draft.phone, { onChange(draft.copy(phone = it)) }, error = errors["phone"], keyboard = KeyboardType.Phone, max = 20)
        Field("House number and street", draft.line1, { onChange(draft.copy(line1 = it)) }, error = errors["line1"])
        Field("Area or landmark (optional)", draft.line2, { onChange(draft.copy(line2 = it)) }, error = errors["line2"])
        Field("City or town", draft.city, { onChange(draft.copy(city = it)) }, error = errors["city"], max = 100)
        Field("State or region (optional)", draft.region, { onChange(draft.copy(region = it)) }, error = errors["region"], max = 100)
        Field("Postal code", draft.postalCode, { onChange(draft.copy(postalCode = it)) }, error = errors["postal_code"], max = 12)
        Field("Label, such as Home (optional)", draft.label, { onChange(draft.copy(label = it)) }, max = 40)
    }
}
