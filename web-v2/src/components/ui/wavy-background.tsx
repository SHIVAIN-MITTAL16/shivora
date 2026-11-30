import { useId, useRef, type ReactNode } from 'react'
import { useInView, useReducedMotion } from 'motion/react'

export type WaveState = 'idle' | 'processing' | 'speaking'

export function WavyBackground({
  children,
  className = '',
  state = 'idle',
  reducedMotion: reducedMotionProp,
  viewBox = '0 0 1440 900',
}: {
  children?: ReactNode
  className?: string
  state?: WaveState
  reducedMotion?: boolean
  viewBox?: string
}) {
  const backgroundRef = useRef<HTMLDivElement | null>(null)
  const inView = useInView(backgroundRef, { amount: 0.1 })
  const systemReducedMotion = useReducedMotion() ?? false
  const reducedMotion = reducedMotionProp ?? systemReducedMotion
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  return (
    <div
      ref={backgroundRef}
      className={['wavy-background', className].filter(Boolean).join(' ')}
      data-state={state}
      data-visible={inView}
      data-reduced-motion={reducedMotion}
    >
      <svg className="environmental-wave-svg" viewBox={viewBox} preserveAspectRatio="xMidYMid slice" focusable="false" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-deep-metal`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d7ddda" stopOpacity=".015" />
            <stop offset=".34" stopColor="#aab1af" stopOpacity=".26" />
            <stop offset=".62" stopColor="#414849" stopOpacity=".36" />
            <stop offset="1" stopColor="#080a0b" stopOpacity=".02" />
          </linearGradient>
          <linearGradient id={`${id}-pearl-fold`} x1="0" y1="0" x2="1" y2=".7">
            <stop offset="0" stopColor="#f4f2ee" stopOpacity=".015" />
            <stop offset=".34" stopColor="#e4e6e2" stopOpacity=".3" />
            <stop offset=".51" stopColor="#aeb6b4" stopOpacity=".11" />
            <stop offset=".71" stopColor="#edf0ec" stopOpacity=".22" />
            <stop offset="1" stopColor="#cbd1ce" stopOpacity=".01" />
          </linearGradient>
          <linearGradient id={`${id}-silver-glint`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".34" stopColor="#e7ebe8" stopOpacity=".05" />
            <stop offset=".49" stopColor="#fff" stopOpacity=".88" />
            <stop offset=".58" stopColor="#e5e9e6" stopOpacity=".13" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-contour`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#c7cfcc" stopOpacity=".03" />
            <stop offset=".5" stopColor="#e7ebe8" stopOpacity=".56" />
            <stop offset="1" stopColor="#c7cfcc" stopOpacity=".04" />
          </linearGradient>
          <clipPath id={`${id}-contour-clip`}>
            <path d="M-40 585 C170 490 296 731 512 646 C738 556 827 536 1013 626 C1201 717 1344 730 1480 618 L1480 940 L-40 940 Z" />
          </clipPath>
        </defs>
        <g className="environmental-wave-layer environmental-wave-layer-deep">
          <path
            d="M-80 566 C94 488 226 657 402 614 C568 574 643 447 817 496 C1012 551 1192 690 1520 558 L1520 940 L-80 940 Z"
            fill={`url(#${id}-deep-metal)`}
          />
        </g>
        <g className="environmental-wave-layer environmental-wave-layer-mid">
          <path
            d="M-80 656 C112 573 247 746 440 683 C623 623 727 564 899 620 C1094 684 1275 769 1520 657 L1520 940 L-80 940 Z"
            fill={`url(#${id}-pearl-fold)`}
          />
          <path
            className="environmental-wave-highlight"
            d="M-70 653 C126 570 247 738 437 676 C626 614 727 558 898 614 C1091 678 1270 760 1510 651"
            fill="none"
            stroke={`url(#${id}-silver-glint)`}
            strokeWidth="15"
          />
        </g>
        <g className="environmental-wave-layer environmental-wave-layer-front">
          <path
            d="M-80 744 C157 647 282 826 506 742 C714 663 806 651 996 711 C1176 770 1332 831 1520 740 L1520 940 L-80 940 Z"
            fill={`url(#${id}-deep-metal)`}
          />
          <path
            className="environmental-wave-highlight environmental-wave-highlight-front"
            d="M-70 739 C155 648 284 813 501 731 C714 650 806 641 991 702 C1176 761 1320 814 1510 734"
            fill="none"
            stroke={`url(#${id}-silver-glint)`}
            strokeWidth="8"
          />
        </g>
        <g className="environmental-contours" clipPath={`url(#${id}-contour-clip)`}>
          <path
            d="M-80 608 C145 523 286 722 490 638 S828 548 1017 632 1328 732 1510 620 M-80 625 C146 540 286 739 490 655 S828 565 1017 649 1328 749 1510 637 M-80 642 C146 557 286 756 490 672 S828 582 1017 666 1328 766 1510 654 M-80 659 C146 574 286 773 490 689 S828 599 1017 683 1328 783 1510 671 M-80 676 C146 591 286 790 490 706 S828 616 1017 700 1328 800 1510 688 M-80 693 C146 608 286 807 490 723 S828 633 1017 717 1328 817 1510 705 M-80 710 C146 625 286 824 490 740 S828 650 1017 734 1328 834 1510 722"
            fill="none"
            stroke={`url(#${id}-contour)`}
            strokeWidth="1.25"
          />
        </g>
      </svg>
      {children && <div className="wavy-background-content">{children}</div>}
    </div>
  )
}
