package com.apseshopping.app.ui.checkout

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.input.KeyboardType
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.apseshopping.app.ui.LocalContainer
import com.apseshopping.app.ui.components.Choice
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.Quiet

/** Picks an online payment method for something already ordered. */
@Composable
fun PayChoices(amount: String, busy: Boolean, onPay: (provider: String, phone: String?) -> Unit) {
    val config by LocalContainer.current.catalogue.config.collectAsStateWithLifecycle()
    val methods = config?.paymentMethods.orEmpty().filter { it.mode != "offline" }
    var chosen by rememberSaveable { mutableStateOf<String?>(null) }
    var phone by rememberSaveable { mutableStateOf("") }
    if (methods.isEmpty()) return Quiet("Online payment is not available right now. Try again later or contact support.")
    val method = methods.find { it.key == chosen } ?: methods.first()
    if (methods.size > 1) for (m in methods) Choice(m.label, m == method) { chosen = m.key } else Quiet(method.label)
    val needsPhone = method.mode == "phone"
    if (needsPhone) Field("Phone number to charge", phone, { phone = it }, keyboard = KeyboardType.Phone, max = 20)
    MainButton("Pay $amount", busy, enabled = !needsPhone || phone.count(Char::isDigit) >= 7) { onPay(method.key, phone.trim().takeIf { needsPhone }) }
}
