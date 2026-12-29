package com.apseshopping.app.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.apseshopping.app.ui.LocalOnline

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)

@Composable
fun Quiet(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)

@Composable
fun Panel(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow)
    val body: @Composable ColumnScope.() -> Unit = {
        Column(Modifier.fillMaxWidth().padding(16.dp), Arrangement.spacedBy(8.dp), content = content)
    }
    if (onClick == null) Card(modifier.fillMaxWidth(), colors = colors, content = body) else Card(onClick, modifier.fillMaxWidth(), colors = colors, content = body)
}

/** A label and an amount or fact, read together by TalkBack. */
@Composable
fun Fact(label: String, value: String, strong: Boolean = false) {
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(16.dp)) {
        val style = if (strong) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodyMedium
        Text(label, Modifier.weight(1f), style = style, color = if (strong) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, Modifier.weight(1f), style = style, fontWeight = if (strong) FontWeight.SemiBold else null, textAlign = TextAlign.End)
    }
}

/** Server status keys such as pending_payment, in words. */
fun statusLabel(key: String): String = when (key) {
    "pending_payment" -> "Waiting for payment"
    "cod" -> "Cash on delivery"
    "no_show" -> "Missed"
    "pending_customer" -> "Waiting for you"
    "changed_mind" -> "Changed my mind"
    else -> key.replace('_', ' ').replaceFirstChar { it.uppercase() }
}

private val GOOD = setOf("paid", "delivered", "confirmed", "completed", "succeeded", "verified", "accepted", "resolved", "approved")
private val BAD = setOf("cancelled", "failed", "declined", "rejected", "void", "no_show")

@Composable
fun StatusChip(status: String) {
    val colors = MaterialTheme.colorScheme
    val (background, text) = when (status) {
        in GOOD -> colors.tertiaryContainer to colors.onTertiaryContainer
        in BAD -> colors.errorContainer to colors.onErrorContainer
        else -> colors.secondaryContainer to colors.onSecondaryContainer
    }
    Label(statusLabel(status), background, text)
}

@Composable
fun Label(
    text: String,
    background: androidx.compose.ui.graphics.Color = MaterialTheme.colorScheme.surfaceContainerHighest,
    color: androidx.compose.ui.graphics.Color = MaterialTheme.colorScheme.onSurfaceVariant,
) = Surface(color = background, contentColor = color, shape = MaterialTheme.shapes.small) {
    Text(text, Modifier.padding(horizontal = 8.dp, vertical = 4.dp), style = MaterialTheme.typography.labelMedium)
}

/** The main button of a screen. It shows progress and refuses taps while [busy], and when offline if it [needsNetwork]. */
@Composable
fun MainButton(
    text: String,
    busy: Boolean = false,
    enabled: Boolean = true,
    needsNetwork: Boolean = true,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val online = LocalOnline.current || !needsNetwork
    Column(modifier) {
        Button(onClick, Modifier.fillMaxWidth().heightIn(min = 48.dp), enabled = enabled && !busy && online) {
            if (busy) {
                CircularProgressIndicator(
                    Modifier.padding(4.dp).widthIn(max = 20.dp).heightIn(max = 20.dp).semantics { contentDescription = "Working" },
                    strokeWidth = 2.dp,
                )
            } else {
                Text(text)
            }
        }
        if (!online) Quiet("Connect to the internet to do this.", Modifier.padding(top = 4.dp))
    }
}

@Composable
fun SecondButton(text: String, enabled: Boolean = true, needsNetwork: Boolean = true, modifier: Modifier = Modifier, onClick: () -> Unit) =
    OutlinedButton(onClick, modifier.fillMaxWidth().heightIn(min = 48.dp), enabled = enabled && (LocalOnline.current || !needsNetwork)) { Text(text) }

@Composable
fun Field(
    label: String,
    value: String,
    onChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    error: String? = null,
    hint: String? = null,
    keyboard: KeyboardType = KeyboardType.Text,
    lines: Int = 1,
    max: Int = 200,
) = OutlinedTextField(
    value = value,
    onValueChange = { if (it.length <= max) onChange(it) },
    modifier = modifier.fillMaxWidth(),
    label = { Text(label) },
    supportingText = (error ?: hint)?.let { { Text(it) } },
    isError = error != null,
    singleLine = lines == 1,
    minLines = lines,
    keyboardOptions = KeyboardOptions(keyboardType = keyboard),
)

@Composable
fun PasswordField(label: String, value: String, onChange: (String) -> Unit, error: String? = null, hint: String? = null) {
    var visible by rememberSaveable { mutableStateOf(false) }
    OutlinedTextField(
        value = value,
        onValueChange = { if (it.length <= 200) onChange(it) },
        modifier = Modifier.fillMaxWidth(),
        label = { Text(label) },
        supportingText = (error ?: hint)?.let { { Text(it) } },
        isError = error != null,
        singleLine = true,
        visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
        trailingIcon = {
            IconButton({ visible = !visible }) {
                Icon(if (visible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, if (visible) "Hide password" else "Show password")
            }
        },
    )
}

@Composable
fun Choice(text: String, selected: Boolean, detail: String? = null, onSelect: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).selectable(selected, role = Role.RadioButton, onClick = onSelect),
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
    ) {
        RadioButton(selected, onClick = null)
        Column(Modifier.weight(1f)) {
            Text(text)
            if (detail != null) Quiet(detail)
        }
    }
}

@Composable
fun SwitchRow(text: String, checked: Boolean, detail: String? = null, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(checked, enabled, Role.Switch, onValueChange = onChange),
        Arrangement.spacedBy(16.dp),
        Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(text)
            if (detail != null) Quiet(detail)
        }
        Switch(checked, onCheckedChange = null, enabled = enabled)
    }
}

@Composable
fun NavRow(text: String, icon: ImageVector? = null, detail: String? = null, onClick: () -> Unit) = ListItem(
    headlineContent = { Text(text) },
    supportingContent = detail?.let { { Text(it) } },
    leadingContent = icon?.let { { Icon(it, contentDescription = null) } },
    modifier = Modifier.clickable(role = Role.Button, onClick = onClick),
)

/** Minus, the number, plus. Tapping the number lets people type a larger one. */
@Composable
fun QuantityStepper(qty: Int, onChange: (Int) -> Unit, min: Int = 1, max: Int = 100_000, enabled: Boolean = true) {
    var typing by rememberSaveable { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        IconButton({ onChange(qty - 1) }, enabled = enabled && qty > min) { Icon(Icons.Outlined.Remove, "Decrease quantity") }
        TextButton({ typing = true }, enabled = enabled, modifier = Modifier.semantics { contentDescription = "Quantity $qty. Tap to type a number." }) {
            Text("$qty", style = MaterialTheme.typography.titleMedium)
        }
        IconButton({ onChange(qty + 1) }, enabled = enabled && qty < max) { Icon(Icons.Outlined.Add, "Increase quantity") }
    }
    if (typing) {
        var text by rememberSaveable { mutableStateOf("$qty") }
        val number = text.toIntOrNull()?.takeIf { it in min..max }
        AlertDialog(
            onDismissRequest = { typing = false },
            title = { Text("Quantity") },
            text = { Field("Quantity", text, { text = it.filter(Char::isDigit) }, keyboard = KeyboardType.Number, max = 6, error = if (number == null) "Enter $min to $max." else null) },
            confirmButton = { TextButton({ typing = false; number?.let(onChange) }, enabled = number != null) { Text("Set") } },
            dismissButton = { TextButton({ typing = false }) { Text("Go back") } },
        )
    }
}

@Composable
fun Rating(average: Double?, count: Int) {
    if (average == null || count == 0) return
    val shown = String.format(java.util.Locale.getDefault(), "%.1f", average)
    val reviews = if (count == 1) "1 review" else "$count reviews"
    Row(
        Modifier.semantics(mergeDescendants = true) { contentDescription = "Rated $shown out of 5 from $reviews" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.Star, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
        Text(" $shown ($count)", style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
fun RatingInput(rating: Int, onChange: (Int) -> Unit) {
    Row {
        for (star in 1..5) {
            IconButton({ onChange(star) }, Modifier.semantics { stateDescription = if (star == rating) "Selected" else "Not selected" }) {
                Icon(
                    if (star <= rating) Icons.Outlined.Star else Icons.Outlined.StarBorder,
                    contentDescription = if (star == 1) "1 star" else "$star stars",
                    tint = MaterialTheme.colorScheme.primary,
                )
            }
        }
    }
}

/** Asks before something that cannot be undone. */
@Composable
fun ConfirmDialog(title: String, body: String, confirm: String, onDismiss: () -> Unit, onConfirm: () -> Unit) = AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text(title) },
    text = { Text(body) },
    confirmButton = { TextButton({ onDismiss(); onConfirm() }) { Text(confirm) } },
    dismissButton = { TextButton(onDismiss) { Text("Go back") } },
)

fun count(n: Int, one: String, many: String = one + "s") = if (n == 1) "1 $one" else "$n $many"
