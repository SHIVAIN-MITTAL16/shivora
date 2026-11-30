package com.shivain.shivora.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OverlayAssistantLogicTest {
    @Test
    fun overlayMustBeExplicitlyGranted() {
        assertEquals(OverlayPermissionState.REQUIRED, overlayPermissionState(false))
        assertEquals(OverlayPermissionState.GRANTED, overlayPermissionState(true))
    }

    @Test
    fun bubblePositionIsClampedToSafeDisplayBounds() {
        val bounds = OverlayBounds(left = 12, top = 24, right = 412, bottom = 824)
        assertEquals(BubblePosition(12, 24), clampBubblePosition(-50, -80, bounds, 64))
        assertEquals(BubblePosition(348, 760), clampBubblePosition(900, 900, bounds, 64))
    }

    @Test
    fun draggedBubbleSnapsToNearestSideAndCanBeDismissedAtBottom() {
        val bounds = OverlayBounds(left = 0, top = 20, right = 400, bottom = 800)
        assertEquals(BubblePosition(0, 200), snapBubbleToNearestEdge(80, 200, bounds, 64))
        assertEquals(BubblePosition(336, 200), snapBubbleToNearestEdge(300, 200, bounds, 64))
        assertFalse(shouldDismissBubbleOnDrop(600, bounds, 64))
        assertTrue(shouldDismissBubbleOnDrop(680, bounds, 64))
    }

    @Test
    fun gestureDetectorDistinguishesTapFromMovementBeyondTouchSlop() {
        val detector = OverlayTapDragDetector(touchSlopPx = 8)
        detector.begin(10f, 10f)
        assertFalse(detector.move(14f, 14f))
        assertTrue(detector.finish())

        detector.begin(10f, 10f)
        assertTrue(detector.move(25f, 10f))
        assertFalse(detector.finish())
    }
}
