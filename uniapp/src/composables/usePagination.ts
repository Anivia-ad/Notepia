import { computed, getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue'
import type { PageResult } from '@/types/pageResult'

export interface PaginationFetcherParams {
  page: number
  pageSize: number
}

export type PaginationFetcher<T> = (params: PaginationFetcherParams) => Promise<PageResult<T>>

export interface UsePaginationOptions<T> {
  pageSize?: number
  fetcher: PaginationFetcher<T>
  getItemKey?: (item: T) => string | number
}

export interface RefreshOptions {
  clearBeforeLoad?: boolean
  isPullDown?: boolean
}

const DEFAULT_PAGE_SIZE = 10

export function normalizePageResult<T>(result: PageResult<T> | null | undefined): PageResult<T> {
  const rows = Array.isArray(result?.rows) ? result.rows : []
  const total =
    typeof result?.total === 'number' && Number.isFinite(result.total) && result.total >= 0
      ? result.total
      : rows.length

  return { rows, total }
}

export function mergeUniqueItems<T>(
  existing: readonly T[],
  incoming: readonly T[],
  getItemKey?: (item: T) => string | number,
): T[] {
  if (!getItemKey) {
    return [...existing, ...incoming]
  }

  const seen = new Set<string | number>()
  const merged: T[] = []

  for (const item of existing) {
    const key = getItemKey(item)
    if (!seen.has(key)) {
      seen.add(key)
      merged.push(item)
    }
  }

  for (const item of incoming) {
    const key = getItemKey(item)
    if (!seen.has(key)) {
      seen.add(key)
      merged.push(item)
    }
  }

  return merged
}

export function isPageFinished(
  rowsLength: number,
  loadedLength: number,
  total: number,
  currentPage: number,
  pageSize: number,
): boolean {
  return (
    rowsLength === 0 ||
    loadedLength >= total ||
    (rowsLength >= pageSize && currentPage * pageSize >= total)
  )
}

export function usePagination<T>(options: UsePaginationOptions<T>) {
  const rawPageSize = options.pageSize ?? DEFAULT_PAGE_SIZE
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0 ? rawPageSize : DEFAULT_PAGE_SIZE

  const items = shallowRef<T[]>([])
  const total = ref(0)
  const page = ref(1)
  const loading = ref(false)
  const loadingMore = ref(false)
  const refreshing = ref(false)
  const error = ref('')
  const loadMoreError = ref('')
  const initialized = ref(false)
  const finished = ref(false)

  let requestSeq = 0

  const hasMore = computed(() => !finished.value)
  const isEmpty = computed(
    () => initialized.value && !loading.value && !error.value && items.value.length === 0,
  )

  async function refresh(refreshOptions: RefreshOptions = {}): Promise<void> {
    requestSeq += 1
    const seq = requestSeq

    if (refreshOptions.clearBeforeLoad) {
      items.value = []
      total.value = 0
      page.value = 1
      initialized.value = false
      finished.value = false
    }

    loading.value = true
    loadingMore.value = false
    refreshing.value = Boolean(refreshOptions.isPullDown)
    error.value = ''
    loadMoreError.value = ''

    try {
      const raw = await options.fetcher({ page: 1, pageSize })
      if (seq !== requestSeq) {
        return
      }

      const normalized = normalizePageResult(raw)
      const uniqueRows = mergeUniqueItems([], normalized.rows, options.getItemKey)
      items.value = uniqueRows
      total.value = normalized.total
      page.value = 1
      initialized.value = true
      finished.value = isPageFinished(
        normalized.rows.length,
        uniqueRows.length,
        normalized.total,
        1,
        pageSize,
      )
    } catch (err) {
      if (seq !== requestSeq) {
        return
      }
      error.value =
        err instanceof Error && err.message.trim() ? err.message : '加载失败，请稍后重试'
    } finally {
      if (seq === requestSeq) {
        loading.value = false
        refreshing.value = false
      }
    }
  }

  async function loadMore(): Promise<void> {
    if (loading.value || loadingMore.value || finished.value || !initialized.value) {
      return
    }

    requestSeq += 1
    const seq = requestSeq
    const nextPage = page.value + 1

    loadingMore.value = true
    loadMoreError.value = ''

    try {
      const raw = await options.fetcher({ page: nextPage, pageSize })
      if (seq !== requestSeq) {
        return
      }

      const normalized = normalizePageResult(raw)
      const merged = mergeUniqueItems(items.value, normalized.rows, options.getItemKey)
      items.value = merged
      total.value = normalized.total
      page.value = nextPage
      error.value = ''
      finished.value = isPageFinished(
        normalized.rows.length,
        merged.length,
        normalized.total,
        nextPage,
        pageSize,
      )
    } catch (err) {
      if (seq !== requestSeq) {
        return
      }
      loadMoreError.value =
        err instanceof Error && err.message.trim() ? err.message : '加载更多失败，点击重试'
    } finally {
      if (seq === requestSeq) {
        loadingMore.value = false
      }
    }
  }

  function reset(): void {
    requestSeq += 1
    items.value = []
    total.value = 0
    page.value = 1
    loading.value = false
    loadingMore.value = false
    refreshing.value = false
    error.value = ''
    loadMoreError.value = ''
    initialized.value = false
    finished.value = false
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      requestSeq += 1
    })
  }

  return {
    items,
    total,
    page,
    pageSize,
    loading,
    loadingMore,
    refreshing,
    error,
    loadMoreError,
    initialized,
    finished,
    hasMore,
    isEmpty,
    refresh,
    loadMore,
    reset,
  }
}
