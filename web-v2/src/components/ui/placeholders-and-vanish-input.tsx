import { useEffect, useState, type FormEvent, type RefObject } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowUp } from 'lucide-react'

const promptPlaceholders = [
  'Write a day plan or reminder.',
  'What tasks should be on your list?',
  'Add dates and times if useful.',
]

type PlaceholdersAndVanishInputProps = {
  value: string
  onValueChange: (value: string) => void
  onSubmit: () => void
  inputRef?: RefObject<HTMLTextAreaElement | null>
  vanishing?: boolean
  inputId?: string
  inputLabel?: string
  onFocus?: () => void
  onBlur?: () => void
}

export function PlaceholdersAndVanishInput({
  value,
  onValueChange,
  onSubmit,
  inputRef,
  vanishing = false,
  inputId = 'talk-message',
  inputLabel = 'Your request',
  onFocus,
  onBlur,
}: PlaceholdersAndVanishInputProps) {
  const reducedMotion = useReducedMotion() ?? false
  const [placeholderIndex, setPlaceholderIndex] = useState(0)

  useEffect(() => {
    if (reducedMotion) return
    const timer = window.setInterval(() => {
      setPlaceholderIndex((index) => (index + 1) % promptPlaceholders.length)
    }, 4200)
    return () => window.clearInterval(timer)
  }, [reducedMotion])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (value.trim()) onSubmit()
  }

  return (
    <form className="talk-composer" onSubmit={handleSubmit}>
      <label className="visually-hidden" htmlFor={inputId}>
        {inputLabel}
      </label>
      <motion.textarea
        ref={inputRef}
        id={inputId}
        name="message"
        rows={2}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={promptPlaceholders[placeholderIndex] ?? promptPlaceholders[0]}
        animate={vanishing && !reducedMotion ? { opacity: 0, scale: 0.985 } : { opacity: 1, scale: 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.16 }}
      />
      <div className="composer-controls">
        {value.trim() && (
          <button
            type="button"
            className="clear-draft-button"
            aria-label="Clear draft"
            onClick={() => {
              onValueChange('')
              inputRef?.current?.focus()
            }}
          >
            Clear
          </button>
        )}
        <button
          type="submit"
          className="send-button"
          disabled={!value.trim()}
          aria-label="Review message"
        >
          <span>Review</span>
          <ArrowUp size={17} aria-hidden="true" />
        </button>
      </div>
    </form>
  )
}
