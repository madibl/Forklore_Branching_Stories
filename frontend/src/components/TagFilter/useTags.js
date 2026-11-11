import { useEffect, useState } from 'react'

import { getTags } from '../../services/api'

/**
 * Loads every available tag once.
 *
 * @returns tags (a list of { id, name }, empty until loaded) and error (a message or '')
 */
export function useTags() {
  const [result, setResult] = useState({ tags: [], error: '' })

  useEffect(() => {
    let ignore = false
    getTags()
      .then((tags) => {
        if (!ignore) {
          setResult({ tags, error: '' })
        }
      })
      .catch((requestError) => {
        if (!ignore) {
          setResult({
            tags: [],
            error: requestError instanceof Error ? requestError.message : 'Unable to load tags.',
          })
        }
      })
    return () => {
      ignore = true
    }
  }, [])

  return result
}
