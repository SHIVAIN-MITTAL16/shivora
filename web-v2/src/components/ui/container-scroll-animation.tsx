import { useRef, type ReactNode } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'

export function ContainerScroll({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: ReactNode
  children: ReactNode
}) {
  const targetRef = useRef<HTMLElement | null>(null)
  const reducedMotion = useReducedMotion() ?? false
  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ['start end', 'end start'],
  })
  const rotateX = useTransform(scrollYProgress, [0, 0.5], [7, 0])
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.96, 1])

  return (
    <section className="container-scroll-story" ref={targetRef}>
      <div className="container-scroll-heading">
        <p className="eyebrow">A little more room</p>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      <motion.div
        className="container-scroll-card"
        style={reducedMotion ? undefined : { rotateX, scale, transformPerspective: 1000 }}
      >
        {children}
      </motion.div>
    </section>
  )
}
