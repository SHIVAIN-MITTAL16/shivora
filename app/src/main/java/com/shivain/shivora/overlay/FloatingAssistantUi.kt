package com.shivain.shivora.overlay

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.material3.ExperimentalMaterial3Api

@Composable
internal fun FloatingAssistantAppFrame(
    overlayEnabled: Boolean,
    feedback: String?,
    showPermissionExplanation: Boolean,
    showAssistantEntry: Boolean,
    onToggleOverlay: () -> Unit,
    onOpenPermissionSettings: () -> Unit,
    onDismissPermissionExplanation: () -> Unit,
    onDismissAssistantEntry: () -> Unit,
    onChooseAssistantAction: (String) -> Unit,
    content: @Composable (Modifier) -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF080B0D))
            .windowInsetsPadding(WindowInsets.safeDrawing),
    ) {
        Column(Modifier.fillMaxWidth().background(Color(0xFF101517))) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(54.dp)
                    .padding(horizontal = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "SHIVORA",
                    color = Color(0xFFF1F0ED),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 2.sp,
                )
                Spacer(Modifier.weight(1f))
                TextButton(onClick = onToggleOverlay) {
                    Text(
                        if (overlayEnabled) "Disable Floating Assistant" else "Enable Floating Assistant",
                        color = Color(0xFF91DED8),
                        fontSize = 10.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            if (feedback != null) {
                Text(
                    feedback,
                    color = Color(0xFFFFD3C9),
                    fontSize = 11.sp,
                    modifier = Modifier.padding(start = 14.dp, end = 14.dp, bottom = 8.dp),
                )
            }
        }
        Box(Modifier.fillMaxWidth().weight(1f)) {
            content(Modifier.fillMaxSize())
            if (showAssistantEntry) {
                FloatingAssistantEntrySheet(onDismissAssistantEntry, onChooseAssistantAction)
            }
        }
    }

    if (showPermissionExplanation) {
        AlertDialog(
            onDismissRequest = onDismissPermissionExplanation,
            containerColor = Color(0xFF171D1F),
            title = { Text("Enable Floating Assistant", color = Color(0xFFF1F0ED)) },
            text = {
                Text(
                    "Display over other apps lets SHIVORA show a small draggable shortcut while you use another app. SHIVORA does not read other screens or notifications, and it never records audio in the background. Android requires you to grant this permission in Settings.",
                    color = Color(0xFFC1C9C7),
                )
            },
            confirmButton = {
                TextButton(onClick = onOpenPermissionSettings) {
                    Text("Open permission settings", color = Color(0xFF91DED8))
                }
            },
            dismissButton = {
                TextButton(onClick = onDismissPermissionExplanation) {
                    Text("Not now", color = Color(0xFFC1C9C7))
                }
            },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FloatingAssistantEntrySheet(
    onDismiss: () -> Unit,
    onChooseAction: (String) -> Unit,
) {
    val actions = listOf("Talk", "Plan my day", "Remember", "Budget", "Appointments")
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Color(0xFF121719),
        contentColor = Color(0xFFF1F0ED),
        dragHandle = {
            Surface(
                modifier = Modifier.padding(vertical = 10.dp),
                color = Color(0xFF657274),
                shape = RoundedCornerShape(8.dp),
            ) { Box(Modifier.height(4.dp).fillMaxWidth(.12f)) }
        },
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 30.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("SHIVORA", color = Color(0xFF91DED8), fontSize = 10.sp, letterSpacing = 2.sp)
                    Text("What would you like to do?", color = Color(0xFFF1F0ED), fontSize = 20.sp)
                }
                TextButton(onClick = onDismiss) { Text("Close", color = Color(0xFFB9C2C0)) }
            }
            Spacer(Modifier.height(14.dp))
            actions.chunked(2).forEach { rowActions ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    rowActions.forEach { action ->
                        Button(
                            modifier = Modifier.weight(1f).padding(vertical = 4.dp),
                            onClick = { onChooseAction(action) },
                            shape = RoundedCornerShape(14.dp),
                        ) {
                            Text(action, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    if (rowActions.size == 1) Spacer(Modifier.weight(1f))
                }
            }
        }
    }
}
