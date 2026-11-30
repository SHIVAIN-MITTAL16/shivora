package com.shivain.shivora.overlay

import kotlin.math.abs

internal enum class OverlayPermissionState { REQUIRED, GRANTED }

internal fun overlayPermissionState(canDrawOverlays: Boolean): OverlayPermissionState =
    if (canDrawOverlays) OverlayPermissionState.GRANTED else OverlayPermissionState.REQUIRED

internal data class OverlayBounds(val left: Int, val top: Int, val right: Int, val bottom: Int) {
    val width: Int get() = (right - left).coerceAtLeast(0)
    val height: Int get() = (bottom - top).coerceAtLeast(0)
}

internal data class BubblePosition(val x: Int, val y: Int)

internal fun clampBubblePosition(x: Int, y: Int, bounds: OverlayBounds, bubbleSize: Int): BubblePosition {
    val maxX = (bounds.right - bubbleSize).coerceAtLeast(bounds.left)
    val maxY = (bounds.bottom - bubbleSize).coerceAtLeast(bounds.top)
    return BubblePosition(x.coerceIn(bounds.left, maxX), y.coerceIn(bounds.top, maxY))
}

internal fun snapBubbleToNearestEdge(
    x: Int,
    y: Int,
    bounds: OverlayBounds,
    bubbleSize: Int,
): BubblePosition {
    val clamped = clampBubblePosition(x, y, bounds, bubbleSize)
    val right = (bounds.right - bubbleSize).coerceAtLeast(bounds.left)
    val edgeX = if (abs(clamped.x - bounds.left) <= abs(right - clamped.x)) bounds.left else right
    return BubblePosition(edgeX, clamped.y)
}

internal fun shouldDismissBubbleOnDrop(y: Int, bounds: OverlayBounds, bubbleSize: Int): Boolean =
    y + bubbleSize >= bounds.bottom - (bubbleSize * 2)

internal class OverlayTapDragDetector(private val touchSlopPx: Int) {
    private var downX = 0f
    private var downY = 0f
    private var dragging = false

    fun begin(x: Float, y: Float) {
        downX = x
        downY = y
        dragging = false
    }

    fun move(x: Float, y: Float): Boolean {
        val dx = x - downX
        val dy = y - downY
        if (dx * dx + dy * dy > touchSlopPx.coerceAtLeast(0) * touchSlopPx.coerceAtLeast(0)) {
            dragging = true
        }
        return dragging
    }

    /** Returns true for a tap and false for a drag. */
    fun finish(): Boolean {
        val wasTap = !dragging
        dragging = false
        return wasTap
    }

    fun cancel() {
        dragging = false
    }
}
