import { computed, onUnmounted, ref, watch } from 'vue'
import { searchNote } from '@/api/note'
import type { NoteSearchItem } from '@/types/note'
import { buildNoteSearchSnippet } from '@/utils/noteSearchSnippet'

const DEFAULT_SEARCH_PAGE_SIZE = 6
const DEFAULT_SEARCH_DELAY = 260

interface UseNoteSearchOptions {
  pageSize?: number
  searchDelay?: number
}

export function useNoteSearch(options: UseNoteSearchOptions = {}) {
  const pageSize = options.pageSize ?? DEFAULT_SEARCH_PAGE_SIZE
  const searchDelay = options.searchDelay ?? DEFAULT_SEARCH_DELAY
  const keyword = ref('')
  const loading = ref(false)
  const error = ref('')
  const notes = ref<NoteSearchItem[]>([])
  const total = ref(0)
  const page = ref(1)
  let searchTimer: ReturnType<typeof window.setTimeout> | undefined
  let searchRequestId = 0

  const results = computed(() => {
    return notes.value.map((note) => ({
      note,
      snippet: buildNoteSearchSnippet(note, keyword.value),
    }))
  })

  watch(keyword, () => {
    const trimmedKeyword = keyword.value.trim()

    if (!trimmedKeyword) {
      reset()
      if (page.value !== 1) {
        page.value = 1
      }
      return
    }

    searchRequestId += 1
    notes.value = []
    total.value = 0
    error.value = ''

    if (page.value !== 1) {
      page.value = 1
      return
    }

    scheduleSearch()
  })

  watch(page, () => {
    scheduleSearch(0)
  })

  onUnmounted(() => {
    reset()
  })

  function scheduleSearch(delay = searchDelay) {
    if (searchTimer !== undefined) {
      window.clearTimeout(searchTimer)
    }

    if (keyword.value.trim()) {
      searchRequestId += 1
      loading.value = true
      error.value = ''
    }

    searchTimer = window.setTimeout(() => {
      void loadResults()
    }, delay)
  }

  async function loadResults() {
    const trimmedKeyword = keyword.value.trim()

    if (!trimmedKeyword) {
      reset()
      return
    }

    const currentRequestId = searchRequestId
    loading.value = true
    error.value = ''

    try {
      const pageResult = await searchNote({
        keyword: trimmedKeyword,
        page: page.value,
        pageSize,
      })

      if (currentRequestId !== searchRequestId) {
        return
      }

      notes.value = pageResult.rows
      total.value = pageResult.total
    } catch (searchError) {
      if (currentRequestId !== searchRequestId) {
        return
      }

      notes.value = []
      total.value = 0
      error.value = searchError instanceof Error ? searchError.message : '搜索失败'
    } finally {
      if (currentRequestId === searchRequestId) {
        loading.value = false
      }
    }
  }

  function reset() {
    if (searchTimer !== undefined) {
      window.clearTimeout(searchTimer)
      searchTimer = undefined
    }

    searchRequestId += 1
    notes.value = []
    total.value = 0
    error.value = ''
    loading.value = false
  }

  return {
    keyword,
    loading,
    error,
    results,
    total,
    page,
    pageSize,
    scheduleSearch,
    reset,
  }
}
