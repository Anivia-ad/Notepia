import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, type Ref, type ShallowRef } from 'vue'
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

interface PaginationContext<T> {
  pageSize: number
  fetcher: PaginationFetcher<T>
  getItemKey?: (item: T) => string | number
  items: ShallowRef<T[]>
  total: Ref<number>
  page: Ref<number>
  loading: Ref<boolean>
  loadingMore: Ref<boolean>
  refreshing: Ref<boolean>
  error: Ref<string>
  loadMoreError: Ref<string>
  initialized: Ref<boolean>
  finished: Ref<boolean>
  requestSeq: number
}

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

function resolvePageSize(rawPageSize?: number): number {
  const candidate = rawPageSize ?? DEFAULT_PAGE_SIZE
  return Number.isInteger(candidate) && candidate > 0 ? candidate : DEFAULT_PAGE_SIZE
}

function resolvePaginationErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.trim() ? err.message : fallback
}

function resetPaginationItems<T>(ctx: PaginationContext<T>): void {
  ctx.items.value = []
  ctx.total.value = 0
  ctx.page.value = 1
  ctx.initialized.value = false
  ctx.finished.value = false
}

function applyPaginationPageResult<T>(
  ctx: PaginationContext<T>,
  raw: PageResult<T>,
  targetPage: number,
  baseItems: readonly T[],
): void {
  const normalized = normalizePageResult(raw)
  const merged = mergeUniqueItems(baseItems, normalized.rows, ctx.getItemKey)
  ctx.items.value = merged
  ctx.total.value = normalized.total
  ctx.page.value = targetPage
  ctx.initialized.value = true
  ctx.error.value = ''
  ctx.finished.value = isPageFinished(
    normalized.rows.length,
    merged.length,
    normalized.total,
    targetPage,
    ctx.pageSize,
  )
}

async function executePaginationRefresh<T>(
  ctx: PaginationContext<T>,
  refreshOptions: RefreshOptions,
): Promise<void> {
  const seq = ++ctx.requestSeq
  if (refreshOptions.clearBeforeLoad) {
    resetPaginationItems(ctx)
  }

  ctx.loading.value = true
  ctx.loadingMore.value = false
  ctx.refreshing.value = Boolean(refreshOptions.isPullDown)
  ctx.error.value = ''
  ctx.loadMoreError.value = ''

  try {
    const raw = await ctx.fetcher({ page: 1, pageSize: ctx.pageSize })
    if (seq !== ctx.requestSeq) {
      return
    }
    applyPaginationPageResult(ctx, raw, 1, [])
  } catch (err) {
    if (seq === ctx.requestSeq) {
      ctx.error.value = resolvePaginationErrorMessage(err, '加载失败，请稍后重试')
    }
  } finally {
    if (seq === ctx.requestSeq) {
      ctx.loading.value = false
      ctx.refreshing.value = false
    }
  }
}

async function executePaginationLoadMore<T>(ctx: PaginationContext<T>): Promise<void> {
  if (ctx.loading.value || ctx.loadingMore.value || ctx.finished.value || !ctx.initialized.value) {
    return
  }

  const seq = ++ctx.requestSeq
  const nextPage = ctx.page.value + 1
  ctx.loadingMore.value = true
  ctx.loadMoreError.value = ''

  try {
    const raw = await ctx.fetcher({ page: nextPage, pageSize: ctx.pageSize })
    if (seq !== ctx.requestSeq) {
      return
    }
    applyPaginationPageResult(ctx, raw, nextPage, ctx.items.value)
  } catch (err) {
    if (seq === ctx.requestSeq) {
      ctx.loadMoreError.value = resolvePaginationErrorMessage(err, '加载更多失败，点击重试')
    }
  } finally {
    if (seq === ctx.requestSeq) {
      ctx.loadingMore.value = false
    }
  }
}

function resetPaginationState<T>(ctx: PaginationContext<T>): void {
  ctx.requestSeq += 1
  resetPaginationItems(ctx)
  ctx.loading.value = false
  ctx.loadingMore.value = false
  ctx.refreshing.value = false
  ctx.error.value = ''
  ctx.loadMoreError.value = ''
}

export function usePagination<T>(options: UsePaginationOptions<T>) {
  const ctx: PaginationContext<T> = {
    pageSize: resolvePageSize(options.pageSize),
    fetcher: options.fetcher,
    getItemKey: options.getItemKey,
    items: shallowRef<T[]>([]),
    total: ref(0),
    page: ref(1),
    loading: ref(false),
    loadingMore: ref(false),
    refreshing: ref(false),
    error: ref(''),
    loadMoreError: ref(''),
    initialized: ref(false),
    finished: ref(false),
    requestSeq: 0,
  }

  const hasMore = computed(() => !ctx.finished.value)
  const isEmpty = computed(
    () => ctx.initialized.value && !ctx.loading.value && !ctx.error.value && ctx.items.value.length === 0,
  )

  if (getCurrentScope()) {
    onScopeDispose(() => {
      ctx.requestSeq += 1
    })
  }

  return {
    items: ctx.items,
    total: ctx.total,
    page: ctx.page,
    pageSize: ctx.pageSize,
    loading: ctx.loading,
    loadingMore: ctx.loadingMore,
    refreshing: ctx.refreshing,
    error: ctx.error,
    loadMoreError: ctx.loadMoreError,
    initialized: ctx.initialized,
    finished: ctx.finished,
    hasMore,
    isEmpty,
    refresh: (refreshOptions: RefreshOptions = {}) => executePaginationRefresh(ctx, refreshOptions),
    loadMore: () => executePaginationLoadMore(ctx),
    reset: () => resetPaginationState(ctx),
  }
}
