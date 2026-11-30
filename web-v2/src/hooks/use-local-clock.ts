import { useEffect, useState } from 'react'
import { createLocalClockSnapshot, watchLocalClock } from '@/lib/local-time'

function currentLocalClockSnapshot() {
  return createLocalClockSnapshot(
    new Date(),
    new Intl.DateTimeFormat().resolvedOptions().timeZone,
    new Intl.DateTimeFormat().resolvedOptions().locale,
    new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle,
  )
}

export function useLocalClock() {
  const [snapshot, setSnapshot] = useState(currentLocalClockSnapshot)

  useEffect(() => watchLocalClock(setSnapshot), [])

  return snapshot
}
