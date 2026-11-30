import type { Variants } from 'motion/react'

export const motionEase = [0.22, 1, 0.36, 1] as const

export const motionTiming = {
  quick: 0.18,
  standard: 0.32,
  reveal: 0.48,
}

export const screenVariants: Variants = {
  initial: { opacity: 0, y: 12 },
  enter: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
}

export const reducedScreenVariants: Variants = {
  initial: { opacity: 0 },
  enter: { opacity: 1 },
  exit: { opacity: 0 },
}
