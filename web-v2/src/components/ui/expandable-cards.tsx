import { useCallback, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowUpRight } from 'lucide-react'
import { AnimatedModal } from '@/components/ui/animated-modal'

export type ExpandableCardItem = {
  title: string
  description: string
  detail: string
}

export function ExpandableCards({ items }: { items: ExpandableCardItem[] }) {
  const [active, setActive] = useState<ExpandableCardItem | null>(null)
  const reducedMotion = useReducedMotion() ?? false
  const close = useCallback(() => setActive(null), [])

  return (
    <>
      <div className="expandable-cards">
        {items.map((item, index) => (
          <motion.button
            key={item.title}
            type="button"
            className="expandable-card"
            layoutId={`everyday-card-${item.title}`}
            onClick={() => setActive(item)}
            whileHover={reducedMotion ? undefined : { y: -3 }}
            whileTap={reducedMotion ? undefined : { scale: 0.985 }}
            initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: reducedMotion ? 0 : 0.28, delay: reducedMotion ? 0 : index * 0.045 }}
          >
            <span className="expandable-card-index">0{index + 1}</span>
            <span className="expandable-card-title">{item.title}</span>
            <span className="expandable-card-copy">{item.description}</span>
            <span className="expandable-card-action">
              More details <ArrowUpRight size={16} aria-hidden="true" />
            </span>
          </motion.button>
        ))}
      </div>

      <AnimatedModal
        open={active !== null}
        onClose={close}
        title={active?.title ?? ''}
        description={active?.description}
      >
        <AnimatePresence mode="wait">
          {active && (
            <motion.p
              key={active.title}
              className="expandable-card-detail"
              layoutId={`everyday-card-${active.title}`}
              initial={{ opacity: 0, y: reducedMotion ? 0 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.2 }}
            >
              {active.detail}
            </motion.p>
          )}
        </AnimatePresence>
      </AnimatedModal>
    </>
  )
}
