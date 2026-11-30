package com.shivain.shivora.overlay

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class FloatingAssistantUpdateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        FloatingAssistantService.setEnabled(context, false)
        context.stopService(Intent(context, FloatingAssistantService::class.java))
    }
}
