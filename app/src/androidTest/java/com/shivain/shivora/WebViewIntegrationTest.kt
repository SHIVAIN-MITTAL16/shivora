package com.shivain.shivora

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class WebViewIntegrationTest {
    @Test
    fun packagedInterfaceLoadsAndTrustedBridgeListsNativeReminders() {
        val resultLatch = CountDownLatch(1)
        var result: JSONObject? = null
        var pageError: String? = null
        val handler = Handler(Looper.getMainLooper())

        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { activity ->
                val webView = activity.window.decorView.findWebView()
                if (webView == null) {
                    pageError = "The packaged WebView was not found."
                    resultLatch.countDown()
                } else {
                    val startedAt = SystemClock.uptimeMillis()
                    val poll = object : Runnable {
                        override fun run() {
                            val script = """
                                (function() {
                                  const brand = document.querySelector('.app-brand');
                                  if (!brand) return null;
                                  if (typeof window.ShivoraBridge !== 'object') {
                                    return JSON.stringify({
                                      brand: brand.textContent,
                                      origin: location.origin,
                                      bridge: typeof window.ShivoraBridge
                                    });
                                  }
                                  if (!window.__nativeBridgeTestSent) {
                                    window.__nativeBridgeTestSent = true;
                                    window.ShivoraBridge.onmessage = event => {
                                      window.__nativeBridgeTestResponse = event.data;
                                    };
                                    window.ShivoraBridge.postMessage(JSON.stringify({
                                      operation: 'list',
                                      requestId: 'webview-integration-test'
                                    }));
                                  }
                                  if (!window.__nativeBridgeTestResponse) return null;
                                  return JSON.stringify({
                                    brand: brand.textContent,
                                    origin: location.origin,
                                    bridge: typeof window.ShivoraBridge,
                                    response: window.__nativeBridgeTestResponse
                                  });
                                })()
                            """.trimIndent()
                            webView.evaluateJavascript(script) { encoded ->
                                val json = encoded?.let {
                                    runCatching { JSONArray("[$it]").optString(0) }.getOrNull()
                                }
                                if (!json.isNullOrBlank() && json != "null") {
                                    result = JSONObject(json)
                                    resultLatch.countDown()
                                } else if (SystemClock.uptimeMillis() - startedAt < TEST_TIMEOUT_MS) {
                                    handler.postDelayed(this, POLL_INTERVAL_MS)
                                } else {
                                    pageError = "The packaged page or native bridge did not respond."
                                    resultLatch.countDown()
                                }
                            }
                        }
                    }
                    poll.run()
                }
            }

            assertTrue("The packaged page did not load in time.", resultLatch.await(TEST_TIMEOUT_MS + 2_000, TimeUnit.MILLISECONDS))
            assertNull(pageError)
            val response = requireNotNull(result)
            assertEquals("SHIVORA.", response.getString("brand"))
            assertEquals("https://appassets.androidplatform.net", response.getString("origin"))
            assertEquals("object", response.getString("bridge"))
            val bridgeResponse = JSONObject(response.getString("response"))
            assertTrue(bridgeResponse.getBoolean("ok"))
            assertEquals("webview-integration-test", bridgeResponse.getString("requestId"))
            assertNotNull(bridgeResponse.getJSONArray("reminders"))
        }
    }

    @Test
    fun reviewDialogAndPlanApprovalControlsStayVisibleInNativeWebView() {
        val resultLatch = CountDownLatch(1)
        var result: JSONObject? = null
        var pageError: String? = null
        val handler = Handler(Looper.getMainLooper())

        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { activity ->
                val webView = activity.window.decorView.findWebView()
                if (webView == null) {
                    pageError = "The packaged WebView was not found."
                    resultLatch.countDown()
                } else {
                    webView.evaluateJavascript(REVIEW_DIALOG_TEST_SCRIPT, null)
                    val startedAt = SystemClock.uptimeMillis()
                    val poll = object : Runnable {
                        override fun run() {
                            webView.evaluateJavascript("window.__reviewDialogTestResult || null") { encoded ->
                                val json = encoded?.let {
                                    runCatching { JSONArray("[$it]").optString(0) }.getOrNull()
                                }
                                if (!json.isNullOrBlank() && json != "null") {
                                    result = JSONObject(json)
                                    resultLatch.countDown()
                                } else if (SystemClock.uptimeMillis() - startedAt < TEST_TIMEOUT_MS) {
                                    handler.postDelayed(this, POLL_INTERVAL_MS)
                                } else {
                                    pageError = "The review dialog regression script did not finish."
                                    resultLatch.countDown()
                                }
                            }
                        }
                    }
                    poll.run()
                }
            }

            assertTrue(
                "The native review flow did not finish in time.",
                resultLatch.await(TEST_TIMEOUT_MS + 2_000, TimeUnit.MILLISECONDS),
            )
            assertNull(pageError)
            val state = requireNotNull(result)
            assertTrue("The web test failed: ${state.optString("error")}", state.optString("error").isEmpty())
            assertEquals("Review your message", state.getString("modalTitle"))
            assertEquals("Remind me in 2 minutes to drink water.", state.getString("draft"))
            assertTrue(state.getBoolean("dialogVisible"))
            assertTrue(state.getBoolean("headerVisible"))
            assertTrue(state.getBoolean("draftVisible"))
            assertTrue(state.getBoolean("keepEditingVisible"))
            assertTrue(state.getBoolean("submitVisible"))
            assertTrue(state.getBoolean("longDraftScrollsInternally"))
            assertTrue(state.getBoolean("footerStaysVisibleWithLongDraft"))
            assertTrue(state.getBoolean("scrollResetOnNavigation"))
            assertEquals("Pay the electricity bill", state.getString("proposedTask"))
            assertTrue(state.getBoolean("discardVisible"))
            assertTrue(state.getBoolean("approveVisible"))
            assertTrue(state.getBoolean("approvalActionsClearDock"))
        }
    }

    private fun View.findWebView(): WebView? {
        if (this is WebView) return this
        if (this !is ViewGroup) return null
        for (index in 0 until childCount) {
            getChildAt(index).findWebView()?.let { return it }
        }
        return null
    }

    companion object {
        private const val TEST_TIMEOUT_MS = 25_000L
        private const val POLL_INTERVAL_MS = 250L
        private val REVIEW_DIALOG_TEST_SCRIPT = """
            (() => {
              const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
              const waitFor = async (lookup, name) => {
                const deadline = Date.now() + 15000;
                while (Date.now() < deadline) {
                  const value = lookup();
                  if (value) return value;
                  await delay(100);
                }
                throw new Error('Timed out waiting for ' + name + '.');
              };
              const setDraft = (textarea, value) => {
                const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
                setter.call(textarea, value);
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
              };
              const visible = element => {
                if (!element) return false;
                const rect = element.getBoundingClientRect();
                const style = getComputedStyle(element);
                return rect.width > 0 && rect.height > 0 &&
                  rect.top >= -1 && rect.bottom <= window.innerHeight + 1 &&
                  style.display !== 'none' && style.visibility !== 'hidden';
              };
              const buttonNamed = (root, label) =>
                Array.from(root.querySelectorAll('button')).find(button => button.textContent.trim() === label);

              (async () => {
                document.documentElement.style.scrollBehavior = 'auto';
                document.documentElement.scrollTop = 180;
                const talkButton = await waitFor(
                  () => document.querySelector('.floating-dock button[aria-label="Talk"]'),
                  'Talk navigation',
                );
                talkButton.click();
                await waitFor(() => Math.abs(window.scrollY) < 1, 'Talk scroll reset');
                const scrollResetOnNavigation = Math.abs(window.scrollY) < 1;
                const textarea = await waitFor(() => document.querySelector('#talk-message'), 'Talk transcript field');
                setDraft(textarea, 'Remind me in 2 minutes to drink water.');
                const reviewButton = await waitFor(
                  () => document.querySelector('button[aria-label="Review message"]:not(:disabled)'),
                  'Review action',
                );
                reviewButton.click();

                const dialog = await waitFor(
                  () => document.querySelector('.sh-modal[role="dialog"]'),
                  'message review dialog',
                );
                await delay(300);
                const draft = dialog.querySelector('.review-message p');
                const content = dialog.querySelector('.sh-modal-content');
                const keepEditing = buttonNamed(dialog, 'Keep editing');
                const submit = buttonNamed(dialog, 'Submit request');
                const dialogVisible = visible(dialog);
                const headerVisible = visible(dialog.querySelector('.sh-modal-header'));
                const draftVisible = visible(draft);
                const keepEditingVisible = visible(keepEditing);
                const submitVisible = visible(submit);
                const modalTitle = dialog.querySelector('#sh-modal-title').textContent.trim();
                const draftText = draft ? draft.textContent.trim() : '';

                if (!keepEditing) throw new Error('Keep editing action is missing.');
                setDraft(
                  document.querySelector('#talk-message'),
                  'Remind me in 2 minutes to drink water. ' + 'Additional detail. '.repeat(60),
                );
                await delay(100);
                const longDraftScrollsInternally = content.scrollHeight > content.clientHeight;
                const footerStaysVisibleWithLongDraft = visible(keepEditing) && visible(submit);
                keepEditing.click();
                await waitFor(() => !document.querySelector('.sh-modal-backdrop'), 'review dialog close');

                const supportedTextarea = await waitFor(() => document.querySelector('#talk-message'), 'Talk transcript field');
                setDraft(supportedTextarea, 'Remind me to pay the electricity bill tomorrow');
                const supportedReviewButton = await waitFor(
                  () => document.querySelector('button[aria-label="Review message"]:not(:disabled)'),
                  'second review action',
                );
                supportedReviewButton.click();
                const secondDialog = await waitFor(() => document.querySelector('.sh-modal[role="dialog"]'), 'second review dialog');
                const submitProposal = buttonNamed(secondDialog, 'Submit request');
                if (!submitProposal) throw new Error('Submit request action is missing.');
                submitProposal.click();

                const taskCard = await waitFor(() => document.querySelector('.plan-review-card'), 'unapproved reminder proposal');
                await delay(350);
                const taskInput = await waitFor(
                  () => taskCard.querySelector('input[aria-label="Task 1 title"]'),
                  'proposed task details',
                );
                const actions = await waitFor(() => taskCard.querySelector('.plan-review-actions'), 'plan approval actions');
                const discard = buttonNamed(actions, 'Discard unapproved plan');
                const approve = buttonNamed(actions, 'Approve plan and save tasks');
                if (!discard || !approve) throw new Error('Plan approval or discard action is missing.');

                actions.scrollIntoView({ block: 'end', behavior: 'instant' });
                await delay(100);
                const dock = document.querySelector('.floating-dock');
                const dockTop = dock ? dock.getBoundingClientRect().top : window.innerHeight;
                const actionsBottom = actions.getBoundingClientRect().bottom;
                if (actionsBottom > dockTop - 8) {
                  document.documentElement.scrollTop += actionsBottom - dockTop + 8;
                }
                await delay(50);

                const controlsClearDock =
                  discard.getBoundingClientRect().bottom <= dockTop &&
                  approve.getBoundingClientRect().bottom <= dockTop;
                window.__reviewDialogTestResult = JSON.stringify({
                  draft: draftText,
                  modalTitle: modalTitle,
                  dialogVisible: dialogVisible,
                  headerVisible: headerVisible,
                  draftVisible: draftVisible,
                  keepEditingVisible: keepEditingVisible,
                  submitVisible: submitVisible,
                  longDraftScrollsInternally: longDraftScrollsInternally,
                  footerStaysVisibleWithLongDraft: footerStaysVisibleWithLongDraft,
                  scrollResetOnNavigation: scrollResetOnNavigation,
                  proposedTask: taskInput.value,
                  discardVisible: visible(discard),
                  approveVisible: visible(approve),
                  approvalActionsClearDock: controlsClearDock
                });
              })().catch(error => {
                window.__reviewDialogTestResult = JSON.stringify({ error: String(error && error.message || error) });
              });
            })();
        """.trimIndent()
    }
}
