import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { searchNote, type SearchNoteParams } from '@/api/note'
import { isPageFinished, mergeUniqueItems, normalizePageResult } from '@/composables/usePagination'
import type { NoteSearchItem, NoteSort } from '@/types/note'
import type { PageResult } from '@/types/pageResult'
import { buildNoteSearchSnippet } from '@/utils/noteSearchSnippet'

const DEFAULT_SEARCH_PAGE_SIZE = 10
const DEFAULT_DEBOUNCE_MS = 300

export interface NoteSearchResultItem {
  note: NoteSearchItem
  snippet: string
}

export interface UseNoteSearchOptions {
  pageSize?: number
  debounceMs?: number
  courseId?: () => number | null
  sort?: () => NoteSort
  fetcher?: (params: SearchNoteParams) => Promise<PageResult<NoteSearchItem>>
}

export function useNoteSearch(options: UseNoteSearchOptions = {}) {
  const rawPageSize = options.pageSize ?? DEFAULT_SEARCH_PAGE_SIZE
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0
      ? Math.min(rawPageSize, 20)
      : DEFAULT_SEARCH_PAGE_SIZE
  const debounceMs =
    typeof options.debounceMs === 'number' &&
    Number.isFinite(options.debounceMs) &&
    options.debounceMs >= 0
      ? options.debounceMs
      : DEFAULT_DEBOUNCE_MS
  const searchFetcher =
    options.fetcher ?? ((params: SearchNoteParams) => searchNote(params, { silentError: true }))

  const keyword = ref('')
  const activeKeyword = ref('')
  const notes = shallowRef<NoteSearchItem[]>([])
  const total = ref(0)
  const page = ref(1)
  const loading = ref(false)
  const loadingMore = ref(false)
  const error = ref('')
  const loadMoreError = ref('')
  const initialized = ref(false)
  const finished = ref(false)

  let debounceTimer: ReturnType<typeof setTimeout> | undefined
  let requestSeq = 0

  const trimmedKeyword = computed(() => keyword.value.trim())
  const isSearchActive = computed(() => trimmedKeyword.value.length > 0)
  const hasMore = computed(() => !finished.value)

  const results = computed<NoteSearchResultItem[]>(() => {
    const queryForSnippet = activeKeyword.value || trimmedKeyword.value
    return notes.value.map((note) => ({
      note,
      snippet: buildNoteSearchSnippet(note, queryForSnippet),
    }))
  })

  function resolveSearchScope(): { courseId?: number; sort?: NoteSort } {
    const rawCourseId = options.courseId?.() ?? null
    const courseId =
      typeof rawCourseId === 'number' && Number.isSafeInteger(rawCourseId) && rawCourseId > 0
        ? rawCourseId
        : undefined
    const sort = options.sort?.()
    return {
      ...(courseId !== undefined ? { courseId } : {}),
      ...(sort !== undefined ? { sort } : {}),
    }
  }

  function cancelTimer(): void {
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer)
      debounceTimer = undefined
    }
  }

  function resetResults(): void {
    cancelTimer()
    requestSeq += 1
    activeKeyword.value = ''
    notes.value = []
    total.value = 0
    page.value = 1
    loading.value = false
    loadingMore.value = false
    error.value = ''
    loadMoreError.value = ''
    initialized.value = false
    finished.value = false
  }

  async function executeFirstPage(targetKeyword: string, clearBeforeLoad = true): Promise<void> {
    const normalized = targetKeyword.trim()
    if (!normalized) {
      resetResults()
      return
    }

    cancelTimer()
    requestSeq += 1
    const seq = requestSeq

    if (clearBeforeLoad) {
      notes.value = []
      total.value = 0
      page.value = 1
      initialized.value = false
      finished.value = false
    }

    activeKeyword.value = normalized
    loading.value = true
    loadingMore.value = false
    error.value = ''
    loadMoreError.value = ''

    try {
      const raw = await searchFetcher({
        keyword: normalized,
        page: 1,
        pageSize,
        ...resolveSearchScope(),
      })
      if (seq !== requestSeq) {
        return
      }

      const normalizedResult = normalizePageResult(raw)
      const uniqueRows = mergeUniqueItems([], normalizedResult.rows, (item) => item.id)
      notes.value = uniqueRows
      total.value = normalizedResult.total
      page.value = 1
      initialized.value = true
      finished.value = isPageFinished(
        normalizedResult.rows.length,
        uniqueRows.length,
        normalizedResult.total,
        1,
        pageSize,
      )
    } catch (searchError) {
      if (seq !== requestSeq) {
        return
      }
      error.value =
        searchError instanceof Error && searchError.message.trim()
          ? searchError.message
          : '搜索失败，请稍后重试'
    } finally {
      if (seq === requestSeq) {
        loading.value = false
      }
    }
  }

  watch(
    trimmedKeyword,
    (trimmed) => {
      if (!trimmed) {
        resetResults()
        return
      }

      cancelTimer()
      requestSeq += 1
      activeKeyword.value = trimmed
      notes.value = []
      total.value = 0
      page.value = 1
      error.value = ''
      loadMoreError.value = ''
      loading.value = true
      loadingMore.value = false
      initialized.value = false
      finished.value = false

      debounceTimer = setTimeout(() => {
        debounceTimer = undefined
        void executeFirstPage(trimmed, false)
      }, debounceMs)
    },
    { flush: 'sync' },
  )

  async function submitSearch(): Promise<void> {
    cancelTimer()
    const trimmed = keyword.value.trim()
    if (!trimmed) {
      resetResults()
      return
    }
    return executeFirstPage(trimmed, true)
  }

  async function refresh(): Promise<void> {
    cancelTimer()
    const trimmed = keyword.value.trim()
    if (!trimmed) {
      resetResults()
      return
    }
    return executeFirstPage(trimmed, false)
  }

  async function retriggerSearch(): Promise<void> {
    cancelTimer()
    const trimmed = keyword.value.trim()
    if (!trimmed) {
      resetResults()
      return
    }
    return executeFirstPage(trimmed, true)
  }

  async function loadMore(): Promise<void> {
    const trimmed = activeKeyword.value || keyword.value.trim()
    if (!trimmed || loading.value || loadingMore.value || finished.value || !initialized.value) {
      return
    }

    requestSeq += 1
    const seq = requestSeq
    const nextPage = page.value + 1

    loadingMore.value = true
    loadMoreError.value = ''

    try {
      const raw = await searchFetcher({
        keyword: trimmed,
        page: nextPage,
        pageSize,
        ...resolveSearchScope(),
      })
      if (seq !== requestSeq) {
        return
      }

      const normalizedResult = normalizePageResult(raw)
      const merged = mergeUniqueItems(notes.value, normalizedResult.rows, (item) => item.id)
      notes.value = merged
      total.value = normalizedResult.total
      page.value = nextPage
      error.value = ''
      finished.value = isPageFinished(
        normalizedResult.rows.length,
        merged.length,
        normalizedResult.total,
        nextPage,
        pageSize,
      )
    } catch (searchError) {
      if (seq !== requestSeq) {
        return
      }
      loadMoreError.value =
        searchError instanceof Error && searchError.message.trim()
          ? searchError.message
          : '加载更多失败，点击重试'
    } finally {
      if (seq === requestSeq) {
        loadingMore.value = false
      }
    }
  }

  function clear(): void {
    if (keyword.value !== '') {
      keyword.value = ''
    }
    resetResults()
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      cancelTimer()
      requestSeq += 1
    })
  }

  return {
    keyword,
    activeKeyword,
    trimmedKeyword,
    isSearchActive,
    results,
    total,
    page,
    pageSize,
    loading,
    loadingMore,
    error,
    loadMoreError,
    initialized,
    finished,
    hasMore,
    submitSearch,
    refresh,
    retriggerSearch,
    loadMore,
    clear,
  }
}
