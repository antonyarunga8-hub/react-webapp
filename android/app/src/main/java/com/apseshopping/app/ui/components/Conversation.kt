package com.apseshopping.app.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.apseshopping.app.core.Dates

data class Message(val id: Any, val from: String, val body: String, val at: String, val mine: Boolean)

@Composable
fun Conversation(messages: List<Message>) {
    SectionTitle("Messages")
    if (messages.isEmpty()) Quiet("No messages yet.")
    for (message in messages) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = if (message.mine) Alignment.End else Alignment.Start) {
            Surface(
                Modifier.fillMaxWidth(0.88f).semantics(mergeDescendants = true) {},
                shape = MaterialTheme.shapes.medium,
                color = if (message.mine) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh,
            ) {
                Column(Modifier.padding(12.dp), Arrangement.spacedBy(4.dp)) {
                    Text(message.from, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.labelLarge)
                    Text(message.body)
                    Text(Dates.dateTime(message.at), style = MaterialTheme.typography.labelSmall)
                }
            }
        }
    }
}

/** The text is cleared only once it has been sent. */
@Composable
fun MessageBox(label: String, busy: Boolean, onSend: (body: String, onSent: () -> Unit) -> Unit) {
    var text by rememberSaveable { mutableStateOf("") }
    Field(label, text, { text = it }, lines = 2, max = 2000)
    MainButton("Send", busy, enabled = text.isNotBlank()) { onSend(text.trim()) { text = "" } }
}
