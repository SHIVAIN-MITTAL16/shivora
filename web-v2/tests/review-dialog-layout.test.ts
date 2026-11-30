import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const modal = readFileSync(new URL('../src/components/ui/animated-modal.tsx', import.meta.url), 'utf8')
const styles = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('review dialog keeps its draft and actions reachable in a short native WebView viewport', () => {
  assert.match(modal, /createPortal\([\s\S]*document\.body/)
  assert.match(modal, /window\.visualViewport/)
  assert.match(modal, /--sh-viewport-height/)
  assert.match(modal, /role="dialog"[\s\S]*aria-modal="true"/)
  assert.doesNotMatch(modal, /initial=\{reducedMotion\s*\?\s*\{\s*opacity:\s*0\s*\}\s*:\s*\{\s*opacity:\s*0,\s*scale:/)

  assert.match(styles, /\.sh-modal-backdrop\s*\{[^}]*position:\s*fixed;[^}]*z-index:\s*10000/s)
  assert.match(styles, /\.sh-modal\s*\{[^}]*max-height:\s*min\(720px,\s*calc\(var\(--sh-viewport-height/s)
  assert.match(styles, /\.sh-modal-content\s*\{[^}]*overflow-y:\s*auto/s)
  assert.match(styles, /\.sh-modal-footer\s*>\s*button\s*\{[^}]*min-height:\s*48px/s)
  assert.match(styles, /\.app-shell \.talk-screen\s*\{[^}]*padding-bottom:\s*calc\(132px/s)

  assert.match(app, /<span className="micro-label">YOUR DRAFT<\/span>/)
  assert.match(app, /className="modal-secondary" onClick=\{closeReview\}>Keep editing/)
  assert.match(app, /className="modal-primary" onClick=\{submitReviewedMessage\}>Submit request/)
})
