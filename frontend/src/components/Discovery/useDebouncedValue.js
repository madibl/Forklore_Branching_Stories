import { useEffect, useState } from 'react'

/**
 * Returns the value only after it has stopped changing for delayMs, so a fast typist triggers one
 * request instead of one per key press.
 *
 * @param value the value that changes quickly
 * @param delayMs how long the value must stay the same before it is returned
 */
export function useDebouncedValue(value, delayMs) {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}
