import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight } from 'lucide-react'

export type WalkthroughSlide = {
  title: string
  description: string
  visual: ReactNode
}

export function ImagesSlider({ slides }: { slides: WalkthroughSlide[] }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const reducedMotion = useReducedMotion() ?? false
  const slide = slides[activeIndex]

  if (!slide) return null

  function move(direction: -1 | 1) {
    setActiveIndex((index) => (index + direction + slides.length) % slides.length)
  }

  return (
    <section className="images-slider" aria-label="SHIVORA product walkthrough">
      <AnimatePresence mode="wait" initial={false}>
        <motion.article
          key={slide.title}
          className="walkthrough-slide"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -18 }}
          transition={{ duration: reducedMotion ? 0 : 0.24 }}
          aria-live="polite"
        >
          <div className="walkthrough-visual">{slide.visual}</div>
          <div className="walkthrough-copy">
            <p className="eyebrow">HOW IT WORKS</p>
            <h3>{slide.title}</h3>
            <p>{slide.description}</p>
          </div>
        </motion.article>
      </AnimatePresence>
      <div className="walkthrough-controls">
        <span aria-live="polite">{String(activeIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}</span>
        <div>
          <button type="button" onClick={() => move(-1)} aria-label="Previous walkthrough slide">
            <ArrowLeft size={17} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => move(1)} aria-label="Next walkthrough slide">
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}
