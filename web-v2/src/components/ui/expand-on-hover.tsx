import { motion, useReducedMotion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'

export type PersonaOption<T extends string> = {
  id: T
  label: string
  description: string
  icon: LucideIcon
}

export function ExpandOnHover<T extends string>({
  items,
  selected,
  onSelect,
}: {
  items: PersonaOption<T>[]
  selected: T
  onSelect: (id: T) => void
}) {
  const [hovered, setHovered] = useState<T | null>(null)
  const reducedMotion = useReducedMotion() ?? false

  return (
    <div className="persona-gallery" role="group" aria-label="Choose a communication style" onMouseLeave={() => setHovered(null)}>
      {items.map(({ id, label, description, icon: Icon }) => {
        const emphasized = hovered === id || (hovered === null && selected === id)
        const isSelected = selected === id

        return (
          <motion.button
            key={id}
            type="button"
            className={`persona-gallery-card ${emphasized ? 'is-expanded' : ''} ${isSelected ? 'is-selected' : ''}`}
            layout={!reducedMotion}
            style={{ flexGrow: emphasized ? 1.65 : 1 }}
            onMouseEnter={() => setHovered(id)}
            onFocus={() => setHovered(id)}
            onBlur={() => setHovered(null)}
            onClick={() => onSelect(id)}
            aria-pressed={isSelected}
            whileTap={reducedMotion ? undefined : { scale: 0.98 }}
            transition={{ duration: reducedMotion ? 0 : 0.22 }}
          >
            <span className="persona-gallery-icon"><Icon size={22} aria-hidden="true" /></span>
            <span className="persona-gallery-label">{label}</span>
            <span className="persona-gallery-description">{description}</span>
            <span className="persona-gallery-state">{isSelected ? 'Selected' : 'Choose'}</span>
          </motion.button>
        )
      })}
    </div>
  )
}
