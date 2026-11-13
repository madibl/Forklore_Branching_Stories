import { useCallback, useEffect, useState } from 'react'

import { getPublicStories } from '../../services/api'

// Number of stories asked for with each request
const PAGE_SIZE = 12

// The state for a filter that has not loaded anything yet; the first page is requested at once
function initialState(filterKey) {
  return {
    filterKey,
    stories: [],
    loadedPage: -1,
    totalPages: 0,
    requestPage: 0,
    requestId: 0,
    isLoading: true,
    error: '',
  }
}

/**
 * Loads public stories for the discovery page, one page at a time. The first page loads on its own
 * and again whenever the search text or tags change; loadMore adds the next page to the list, or
 * tries again after an error.
 *
 * @param query optional text to find in the title or description
 * @param tags optional tag names a story must all have
 * @returns stories, hasMore, isLoading (a request is in flight), error (a message or ''),
 *   and loadMore
 */
export function useDiscovery({ query = '', tags = [] } = {}) {
  // The filter is turned into a string so a new array with the same tags does not reload
  const filterKey = JSON.stringify({ query, tags })
  const [state, setState] = useState(() => initialState(filterKey))

  // A change of filter throws away the old results and starts again from the first page
  if (state.filterKey !== filterKey) {
    setState(initialState(filterKey))
  }

  const { requestPage, requestId } = state
  useEffect(() => {
    let ignore = false
    const filter = JSON.parse(filterKey)
    getPublicStories({ page: requestPage, size: PAGE_SIZE, ...filter })
      .then((loaded) => {
        if (ignore) {
          return
        }
        setState((previous) => ({
          ...previous,
          stories: requestPage === 0 ? loaded.items : [...previous.stories, ...loaded.items],
          loadedPage: loaded.page,
          totalPages: loaded.totalPages,
          isLoading: false,
          error: '',
        }))
      })
      .catch((requestError) => {
        if (ignore) {
          return
        }
        setState((previous) => ({
          ...previous,
          isLoading: false,
          error: requestError instanceof Error ? requestError.message : 'Unable to load stories.',
        }))
      })

    return () => {
      ignore = true
    }
  }, [filterKey, requestPage, requestId])

  // Requests the page after the last loaded one; after an error this tries the same page again
  const loadMore = useCallback(() => {
    setState((previous) => ({
      ...previous,
      requestPage: previous.loadedPage + 1,
      requestId: previous.requestId + 1,
      isLoading: true,
      error: '',
    }))
  }, [])

  return {
    stories: state.stories,
    hasMore: !state.error && state.loadedPage + 1 < state.totalPages,
    isLoading: state.isLoading,
    error: state.error,
    loadMore,
  }
}
