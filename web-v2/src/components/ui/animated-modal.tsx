import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useOutsideClick } from '@/hooks/use-outside-click'

type AnimatedModalProps = {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

export function AnimatedModal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: AnimatedModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const reducedMotion = useReducedMotion() ?? false

  const close = useCallback(() => onClose(), [onClose])
  useOutsideClick(dialogRef, close, open)

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    const previousDocumentOverflow = document.documentElement.style.overflow
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    closeRef.current?.focus()
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
      if (event.key !== 'Tab') return

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable?.length) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.documentElement.style.overflow = previousDocumentOverflow
      document.removeEventListener('keydown', handleKeyDown)
      previousFocusRef.current?.focus({ preventScroll: true })
      previousFocusRef.current = null
    }
  }, [close, open])

  useEffect(() => {
    if (!open) return

    const backdrop = document.querySelector<HTMLElement>('.sh-modal-backdrop')
    const visualViewport = window.visualViewport
    const updateViewportHeight = () => {
      const height = visualViewport?.height ?? document.documentElement.clientHeight
      backdrop?.style.setProperty('--sh-viewport-height', `${height}px`)
    }

    updateViewportHeight()
    visualViewport?.addEventListener('resize', updateViewportHeight)
    window.addEventListener('resize', updateViewportHeight)
    return () => {
      visualViewport?.removeEventListener('resize', updateViewportHeight)
      window.removeEventListener('resize', updateViewportHeight)
      backdrop?.style.removeProperty('--sh-viewport-height')
    }
  }, [open])

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="sh-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.2 }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close()
          }}
        >
          <motion.div
            ref={dialogRef}
            className="sh-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sh-modal-title"
            aria-describedby={description ? 'sh-modal-description' : undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.16 }}
          >
            <header className="sh-modal-header">
              <div>
                <h2 id="sh-modal-title">{title}</h2>
                {description && <p id="sh-modal-description">{description}</p>}
              </div>
              <button
                ref={closeRef}
                className="sh-modal-close"
                type="button"
                onClick={close}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </header>
            <div className="sh-modal-content">{children}</div>
            {footer && <footer className="sh-modal-footer">{footer}</footer>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
