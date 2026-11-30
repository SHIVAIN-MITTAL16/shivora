export type NormalizationResult =
  | { ok: true; value: string }
  | { ok: false; message: string }

const MAX_REQUEST_LENGTH = 1000

export function normalizeInput(input: unknown): NormalizationResult {
  if (typeof input !== 'string') {
    return { ok: false, message: 'Enter a request using text or device dictation.' }
  }

  const value = input
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*/g, '\n')
    .trim()

  if (!value) {
    return { ok: false, message: 'Enter a request before submitting it.' }
  }

  if (value.length > MAX_REQUEST_LENGTH) {
    return { ok: false, message: 'Keep a request under 1,000 characters.' }
  }

  return { ok: true, value }
}
