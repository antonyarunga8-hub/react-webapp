package com.apseshopping.app.push

import android.content.Context

/** This build has no google-services.json, so there is nothing to register with. */
@Suppress("UNUSED_PARAMETER")
fun createPushRegistrar(context: Context): PushRegistrar = NoPushRegistrar
