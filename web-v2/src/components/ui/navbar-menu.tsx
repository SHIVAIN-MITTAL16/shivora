import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import type { DockItem } from '@/components/ui/floating-dock'
import { useOutsideClick } from '@/hooks/use-outside-click'

export function NavbarMenu<T extends string>({
  items,
  active,
  onSelect,
}: {
  items: DockItem<T>[]
  active: T
  onSelect: (tab: T) => void
}) {
  const [open, setOpen] = useState(false)
  const reducedMotion = useReducedMotion() ?? false
  const menuRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const closeMenu = useCallback(() => setOpen(false), [])

  useOutsideClick(menuRef, closeMenu, open)

  useEffect(() => {
    if (!open) return
    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [open])

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const menuItems = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
    if (!menuItems?.length) return
    const currentIndex = Array.from(menuItems).findIndex((item) => item === document.activeElement)
    let nextIndex: number | null = null

    if (event.key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % menuItems.length
    if (event.key === 'ArrowUp') nextIndex = currentIndex < 0 ? menuItems.length - 1 : (currentIndex - 1 + menuItems.length) % menuItems.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = menuItems.length - 1
    if (nextIndex !== null) {
      event.preventDefault()
      menuItems[nextIndex]?.focus()
    }
  }

  return (
    <div
      ref={menuRef}
      className="desktop-navbar-menu"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={handleMenuKeyDown}
    >
      <button
        ref={triggerRef}
        type="button"
        className="desktop-menu-trigger"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(true)}
      >
        Explore SHIVORA
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="desktop-menu-panel"
            role="menu"
            initial={{ opacity: 0, y: reducedMotion ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : 4 }}
            transition={{ duration: reducedMotion ? 0 : 0.16 }}
          >
            {items.map(({ title, icon: Icon }) => (
              <button
                key={title}
                type="button"
                role="menuitem"
                className={`desktop-menu-item ${active === title ? 'active' : ''}`}
                aria-current={active === title ? 'page' : undefined}
                onClick={() => {
                  onSelect(title)
                  setOpen(false)
                  triggerRef.current?.focus()
                }}
              >
                <Icon size={18} aria-hidden="true" />
                {title}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
