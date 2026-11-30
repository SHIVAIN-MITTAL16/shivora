import { useRef } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from 'motion/react'
import type { LucideIcon } from 'lucide-react'

export type DockItem<T extends string> = {
  title: T
  icon: LucideIcon
}

function DockButton<T extends string>({
  item,
  active,
  mouseX,
  onSelect,
}: {
  item: DockItem<T>
  active: boolean
  mouseX: MotionValue<number>
  onSelect: () => void
}) {
  const reducedMotion = useReducedMotion() ?? false
  const ref = useRef<HTMLButtonElement | null>(null)
  const distance = useTransform(mouseX, (value) => {
    const bounds = ref.current?.getBoundingClientRect()
    return bounds ? value - bounds.left - bounds.width / 2 : 1000
  })
  const width = useSpring(useTransform(distance, [-100, 0, 100], [48, 56, 48]), {
    stiffness: 180,
    damping: 22,
  })

  return (
    <motion.button
      ref={ref}
      type="button"
      className={`dock-item ${active ? 'active' : ''}`}
      style={{ width: reducedMotion ? 48 : width }}
      onClick={onSelect}
      aria-label={item.title}
      aria-current={active ? 'page' : undefined}
      whileTap={reducedMotion ? undefined : { scale: 0.94 }}
    >
      <item.icon size={20} strokeWidth={active ? 2 : 1.6} aria-hidden="true" />
      <span>{item.title}</span>
    </motion.button>
  )
}

export function FloatingDock<T extends string>({
  items,
  active,
  onSelect,
}: {
  items: DockItem<T>[]
  active: T
  onSelect: (tab: T) => void
}) {
  const mouseX = useMotionValue(Number.POSITIVE_INFINITY)
  const reducedMotion = useReducedMotion() ?? false

  return (
    <motion.nav
      className="floating-dock"
      aria-label="App navigation"
      onMouseMove={(event) => {
        if (!reducedMotion) mouseX.set(event.clientX)
      }}
      onMouseLeave={() => mouseX.set(Number.POSITIVE_INFINITY)}
    >
      {items.map((item) => (
        <DockButton
          key={item.title}
          item={item}
          active={active === item.title}
          mouseX={mouseX}
          onSelect={() => onSelect(item.title)}
        />
      ))}
    </motion.nav>
  )
}
