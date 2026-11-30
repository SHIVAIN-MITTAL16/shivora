import { motion, useReducedMotion } from 'motion/react'

const dots = Array.from({ length: 64 }, (_, index) => index)

export function CanvasRevealEffect({ active }: { active: boolean }) {
  const reducedMotion = useReducedMotion() ?? false

  return (
    <div className={`canvas-reveal-effect ${active ? 'is-active' : ''}`} aria-hidden="true">
      {dots.map((dot) => (
        <motion.i
          key={dot}
          initial={{ opacity: 0.16, scale: 0.65 }}
          animate={active ? { opacity: [0.2, 0.82, 0.42], scale: [0.7, 1, 0.88] } : { opacity: 0.16, scale: 0.65 }}
          transition={{
            duration: reducedMotion ? 0 : 0.5,
            delay: reducedMotion ? 0 : ((dot % 8) + Math.floor(dot / 8)) * 0.012,
          }}
        />
      ))}
    </div>
  )
}
