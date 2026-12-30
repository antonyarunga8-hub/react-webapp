package com.apseshopping.app.ui.account

import android.content.ContentResolver
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.ConfirmDialog
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.PasswordField
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.containerViewModel

private object DeletionRequested

class PrivacyViewModel(private val container: AppContainer) : ViewModel() {
    val actions = Actions(viewModelScope)

    fun export(resolver: ContentResolver, target: Uri) = actions.run {
        val stream = checkNotNull(resolver.openOutputStream(target)) { "Could not open the file" }
        container.account.exportData(stream)
        actions.say("Your data is saved in the file you chose.")
    }

    fun requestDeletion(password: String, reason: String) = actions.run {
        container.account.requestDeletion(password, reason.trim().ifEmpty { null })
        actions.say("We have your request. Our team will handle it and contact you.")
        DeletionRequested
    }
}

@Composable
fun PrivacyScreen() = RequireSignIn("Your data and privacy") {
    val vm = containerViewModel { c, _ -> PrivacyViewModel(c) }
    val context = LocalContext.current
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    var password by remember { mutableStateOf("") }
    var reason by rememberSaveable { mutableStateOf("") }
    var confirming by rememberSaveable { mutableStateOf(false) }
    val chooseFile = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) vm.export(context.contentResolver, uri)
    }
    OnResult(vm.actions) { if (it is DeletionRequested) password = "" }
    AppScreen("Your data and privacy", vm.actions) { modifier ->
        ScrollColumn(modifier) {
            Panel {
                SectionTitle("Get a copy of your data")
                Text("Saves a file with your profile, addresses, orders, reviews, requests and messages. Keep it somewhere private.")
                MainButton("Save my data", busy) { chooseFile.launch("apseshopping-my-data.json") }
            }
            Panel {
                SectionTitle("Delete your account")
                Text("Our team removes your personal details. Records of past orders stay, without your name. Orders in progress must finish first.")
                Field("Reason (optional)", reason, { reason = it }, max = 500, lines = 2)
                PasswordField("Your password", password, { password = it })
                SecondButton("Request deletion", enabled = !busy && password.isNotEmpty()) { confirming = true }
            }
        }
    }
    if (confirming) {
        ConfirmDialog("Ask for your account to be deleted?", "Once our team completes it, this cannot be undone.", "Request deletion", { confirming = false }) {
            vm.requestDeletion(password, reason)
        }
    }
}
