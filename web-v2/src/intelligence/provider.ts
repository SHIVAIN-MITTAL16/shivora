import { classifyIntent } from './classify.ts'
import type { IntelligenceProvider, InferenceSource } from './types.ts'

export const localDeterministicProvider: IntelligenceProvider = {
  source: { kind: 'deterministic', provider: 'shivora-local' } satisfies InferenceSource,
  classify(input, context) {
    return classifyIntent(input, context)
  },
}
