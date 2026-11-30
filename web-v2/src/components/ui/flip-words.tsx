import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react'

export function FlipWords({ words, interval = 3200 }: { words: string[]; interval?: number }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const reducedMotion = useReducedMotion() ?? false
  const wordRef = useRef<HTMLSpanElement | null>(null)
  const inView = useInView(wordRef)

  useEffect(() => {
    if (reducedMotion || !inView || words.length < 2) return
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % words.length)
    }, interval)
    return () => window.clearInterval(timer)
  }, [inView, interval, reducedMotion, words])

  const activeWord = words[activeIndex] ?? words[0] ?? ''

  return (
    <span ref={wordRef} className="flip-words">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={activeWord}
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, filter: 'blur(3px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -7, filter: 'blur(3px)' }}
          transition={{ duration: reducedMotion ? 0 : 0.24 }}
        >
          {activeWord}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
