import { useCallback, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { AnimatedModal } from '@/components/ui/animated-modal'

export type CapabilityCard = {
  eyebrow: string
  title: string
  description: string
  detail: string
  icon: ReactNode
}

export function AppleCardsCarousel({ cards }: { cards: CapabilityCard[] }) {
  const [active, setActive] = useState<CapabilityCard | null>(null)
  const [offset, setOffset] = useState(0)
  const reducedMotion = useReducedMotion() ?? false
  const close = useCallback(() => setActive(null), [])

  function move(direction: -1 | 1) {
    setOffset((value) => (value + direction + cards.length) % cards.length)
  }

  const visibleCards = cards.map((_, index) => cards[(index + offset) % cards.length]).filter(Boolean)

  return (
    <>
      <section className="apple-cards-section" aria-label="SHIVORA capabilities">
        <div className="carousel-heading">
          <div>
            <p className="eyebrow">YOUR SPACES</p>
            <h2>Explore SHIVORA.</h2>
          </div>
          <div className="carousel-arrows">
            <button type="button" onClick={() => move(-1)} aria-label="Previous capability">
              <ArrowLeft size={17} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => move(1)} aria-label="Next capability">
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="apple-cards-track">
          {visibleCards.map((card, index) => (
            <motion.button
              key={`${card.title}-${offset}`}
              type="button"
              className="apple-capability-card"
              onClick={() => setActive(card)}
              initial={{ opacity: 0.75, y: reducedMotion ? 0 : 7 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.22, delay: reducedMotion ? 0 : index * 0.035 }}
              whileTap={reducedMotion ? undefined : { scale: 0.985 }}
            >
              <span className="capability-icon">{card.icon}</span>
              <span className="eyebrow">{card.eyebrow}</span>
              <span className="capability-title">{card.title}</span>
              <span className="capability-description">{card.description}</span>
              <span className="capability-more">Details <ArrowRight size={14} aria-hidden="true" /></span>
            </motion.button>
          ))}
        </div>
      </section>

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
              initial={{ opacity: 0, y: reducedMotion ? 0 : 5 }}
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
