import { useRef } from 'react'
import { motion, useInView, useReducedMotion } from 'motion/react'

const columns = [
  ['MAKE ROOM', 'YOUR PACE', 'BE HEARD'],
  ['REFLECT', 'RECONNECT', 'NOTICE'],
  ['EVERYDAY', 'PRESENCE', 'MEMORY'],
  ['GROW WITH YOU', 'ONE THING', 'AT A TIME'],
]

export function ThreeDMarquee() {
  const reducedMotion = useReducedMotion() ?? false
  const marqueeRef = useRef<HTMLDivElement | null>(null)
  const inView = useInView(marqueeRef, { amount: 0.25 })

  return (
    <div
      ref={marqueeRef}
      className="three-d-marquee"
      role="group"
      aria-label="SHIVORA: an intelligence that grows with you"
    >
      {columns.map((column, columnIndex) => (
        <motion.div
          key={columnIndex}
          className="marquee-column"
          initial={{ opacity: 0, y: 8 }}
          animate={{
            opacity: inView ? 1 : 0.55,
            y: inView && !reducedMotion
              ? columnIndex % 2 === 0 ? [-7, 7] : [7, -7]
              : 0,
          }}
          transition={{
            opacity: { duration: reducedMotion ? 0 : 0.42, delay: reducedMotion ? 0 : columnIndex * 0.06 },
            y: {
              duration: 16 + columnIndex * 2,
              repeat: inView && !reducedMotion ? Infinity : 0,
              repeatType: 'reverse',
              ease: 'linear',
            },
          }}
          style={{ rotateY: columnIndex % 2 === 0 ? -5 : 5 }}
        >
          {column.map((line, lineIndex) => (
            <div className="marquee-tile" key={`${line}-${lineIndex}`}>
              <span>{line}</span>
              <i aria-hidden="true" />
            </div>
          ))}
        </motion.div>
      ))}
    </div>
  )
}
