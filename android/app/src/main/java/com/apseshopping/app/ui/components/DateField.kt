package com.apseshopping.app.ui.components

import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.apseshopping.app.core.Dates
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/** Picks today or a later day. [value] is an ISO date such as 2026-04-30. */
@Composable
fun DateField(label: String, value: String?, onChange: (String?) -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    SecondButton(if (value == null) label else "$label: ${Dates.date(value)}", needsNetwork = false) { open = true }
    if (open) FutureDateDialog({ open = false }) { onChange(it.toString()) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FutureDateDialog(onDismiss: () -> Unit, onPick: (LocalDate) -> Unit) {
    val today = LocalDate.now()
    val picker = rememberDatePickerState(
        selectableDates = object : SelectableDates {
            override fun isSelectableDate(utcTimeMillis: Long) = !day(utcTimeMillis).isBefore(today)
            override fun isSelectableYear(year: Int) = year >= today.year
        },
    )
    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton({
                onDismiss()
                picker.selectedDateMillis?.let { onPick(day(it)) }
            }, enabled = picker.selectedDateMillis != null) { Text("Choose") }
        },
        dismissButton = { TextButton(onDismiss) { Text("Go back") } },
    ) { DatePicker(picker) }
}

/** The picker reports the start of the chosen day in UTC. */
private fun day(utcMillis: Long): LocalDate = Instant.ofEpochMilli(utcMillis).atZone(ZoneOffset.UTC).toLocalDate()
