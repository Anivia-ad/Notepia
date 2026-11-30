import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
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

interface NoteSearchContext {
  options: UseNoteSearchOptions
  pageSize: number
  debounceMs: number
  searchFetcher: (params: SearchNoteParams) => Promise<PageResult<NoteSearchItem>>
  keyword: Ref<string>
  activeKeyword: Ref<string>
  notes: ShallowRef<NoteSearchItem[]>
  total: Ref<number>
  page: Ref<number>
  loading: Ref<boolean>
  loadingMore: Ref<boolean>
  error: Ref<string>
  loadMoreError: Ref<string>
  initialized: Ref<boolean>
  finished: Ref<boolean>
  debounceTimer: ReturnType<typeof setTimeout> | undefined
  requestSeq: number
}

function resolveSearchConfig(options: UseNoteSearchOptions) {
  const rawPageSize = options.pageSize ?? DEFAULT_SEARCH_PAGE_SIZE
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0
      ? Math.min(rawPageSize, 20)
      : DEFAULT_SEARCH_PAGE_SIZE
  const rawDebounce = options.debounceMs
  const debounceMs =
    typeof rawDebounce === 'number' && Number.isFinite(rawDebounce) && rawDebounce >= 0
      ? rawDebounce
      : DEFAULT_DEBOUNCE_MS
  const searchFetcher =
    options.fetcher ?? ((params: SearchNoteParams) => searchNote(params, { silentError: true }))
  return { pageSize, debounceMs, searchFetcher }
}

function resolveSearchScope(options: UseNoteSearchOptions): { courseId?: number; sort?: NoteSort } {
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

function cancelSearchTimer(ctx: NoteSearchContext): void {
  if (ctx.debounceTimer !== undefined) {
    clearTimeout(ctx.debounceTimer)
    ctx.debounceTimer = undefined
  }
}

function clearSearchListOnly(ctx: NoteSearchContext): void {
  ctx.notes.value = []
  ctx.total.value = 0
  ctx.page.value = 1
  ctx.initialized.value = false
  ctx.finished.value = false
}

function resetSearchRuntimeState(ctx: NoteSearchContext): void {
  cancelSearchTimer(ctx)
  ctx.requestSeq += 1
  ctx.activeKeyword.value = ''
  clearSearchListOnly(ctx)
  ctx.loading.value = false
  ctx.loadingMore.value = false
  ctx.error.value = ''
  ctx.loadMoreError.value = ''
}

function applySearchPageResult(
  ctx: NoteSearchContext,
  raw: PageResult<NoteSearchItem>,
  targetPage: number,
  baseNotes: readonly NoteSearchItem[],
): void {
  const normalized = normalizePageResult(raw)
  const merged = mergeUniqueItems(baseNotes, normalized.rows, (item) => item.id)
  ctx.notes.value = merged
  ctx.total.value = normalized.total
  ctx.page.value = targetPage
  ctx.error.value = ''
  ctx.finished.value = isPageFinished(
    normalized.rows.length,
    merged.length,
    normalized.total,
    targetPage,
    ctx.pageSize,
  )
}

function resolveSearchError(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.trim() ? err.message : fallback
}

async function executeSearchFirstPage(
  ctx: NoteSearchContext,
  targetKeyword: string,
  clearBeforeLoad = true,
): Promise<void> {
  const normalized = targetKeyword.trim()
  if (!normalized) {
    resetSearchRuntimeState(ctx)
    return
  }

  cancelSearchTimer(ctx)
  const seq = ++ctx.requestSeq
  if (clearBeforeLoad) {
    clearSearchListOnly(ctx)
  }

  ctx.activeKeyword.value = normalized
  ctx.loading.value = true
  ctx.loadingMore.value = false
  ctx.error.value = ''
  ctx.loadMoreError.value = ''

  try {
    const raw = await ctx.searchFetcher({
      keyword: normalized,
      page: 1,
      pageSize: ctx.pageSize,
      ...resolveSearchScope(ctx.options),
    })
    if (seq !== ctx.requestSeq) {
      return
    }
    applySearchPageResult(ctx, raw, 1, [])
    ctx.initialized.value = true
  } catch (err) {
    if (seq === ctx.requestSeq) {
      ctx.error.value = resolveSearchError(err, '搜索失败，请稍后重试')
    }
  } finally {
    if (seq === ctx.requestSeq) {
      ctx.loading.value = false
    }
  }
}

function prepareDebouncedSearch(ctx: NoteSearchContext, trimmed: string): void {
  if (!trimmed) {
    resetSearchRuntimeState(ctx)
    return
  }

  cancelSearchTimer(ctx)
  ctx.requestSeq += 1
  ctx.activeKeyword.value = trimmed
  clearSearchListOnly(ctx)
  ctx.error.value = ''
  ctx.loadMoreError.value = ''
  ctx.loading.value = true
  ctx.loadingMore.value = false

  ctx.debounceTimer = setTimeout(() => {
    ctx.debounceTimer = undefined
    void executeSearchFirstPage(ctx, trimmed, false)
  }, ctx.debounceMs)
}

async function runImmediateNoteSearch(ctx: NoteSearchContext, clearBeforeLoad: boolean): Promise<void> {
  cancelSearchTimer(ctx)
  const trimmed = ctx.keyword.value.trim()
  if (!trimmed) {
    resetSearchRuntimeState(ctx)
    return
  }
  return executeSearchFirstPage(ctx, trimmed, clearBeforeLoad)
}

function canLoadMoreSearch(ctx: NoteSearchContext, trimmed: string): boolean {
  return (
    Boolean(trimmed) &&
    !ctx.loading.value &&
    !ctx.loadingMore.value &&
    !ctx.finished.value &&
    ctx.initialized.value
  )
}

async function executeSearchLoadMore(ctx: NoteSearchContext): Promise<void> {
  const trimmed = ctx.activeKeyword.value || ctx.keyword.value.trim()
  if (!canLoadMoreSearch(ctx, trimmed)) {
    return
  }

  const seq = ++ctx.requestSeq
  const nextPage = ctx.page.value + 1
  ctx.loadingMore.value = true
  ctx.loadMoreError.value = ''

  try {
    const raw = await ctx.searchFetcher({
      keyword: trimmed,
      page: nextPage,
      pageSize: ctx.pageSize,
      ...resolveSearchScope(ctx.options),
    })
    if (seq === ctx.requestSeq) {
      applySearchPageResult(ctx, raw, nextPage, ctx.notes.value)
    }
  } catch (err) {
    if (seq === ctx.requestSeq) {
      ctx.loadMoreError.value = resolveSearchError(err, '加载更多失败，点击重试')
    }
  } finally {
    if (seq === ctx.requestSeq) {
      ctx.loadingMore.value = false
    }
  }
}

export function useNoteSearch(options: UseNoteSearchOptions = {}) {
  const { pageSize, debounceMs, searchFetcher } = resolveSearchConfig(options)
  const ctx: NoteSearchContext = {
    options,
    pageSize,
    debounceMs,
    searchFetcher,
    keyword: ref(''),
    activeKeyword: ref(''),
    notes: shallowRef<NoteSearchItem[]>([]),
    total: ref(0),
    page: ref(1),
    loading: ref(false),
    loadingMore: ref(false),
    error: ref(''),
    loadMoreError: ref(''),
    initialized: ref(false),
    finished: ref(false),
    debounceTimer: undefined,
    requestSeq: 0,
  }

  const trimmedKeyword = computed(() => ctx.keyword.value.trim())
  const isSearchActive = computed(() => trimmedKeyword.value.length > 0)
  const hasMore = computed(() => !ctx.finished.value)
  const results = computed<NoteSearchResultItem[]>(() => {
    const queryForSnippet = ctx.activeKeyword.value || trimmedKeyword.value
    return ctx.notes.value.map((note) => ({
      note,
      snippet: buildNoteSearchSnippet(note, queryForSnippet),
    }))
  })

  watch(trimmedKeyword, (trimmed) => prepareDebouncedSearch(ctx, trimmed), { flush: 'sync' })

  if (getCurrentScope()) {
    onScopeDispose(() => {
      cancelSearchTimer(ctx)
      ctx.requestSeq += 1
    })
  }

  return {
    keyword: ctx.keyword,
    activeKeyword: ctx.activeKeyword,
    trimmedKeyword,
    isSearchActive,
    results,
    total: ctx.total,
    page: ctx.page,
    pageSize: ctx.pageSize,
    loading: ctx.loading,
    loadingMore: ctx.loadingMore,
    error: ctx.error,
    loadMoreError: ctx.loadMoreError,
    initialized: ctx.initialized,
    finished: ctx.finished,
    hasMore,
    submitSearch: () => runImmediateNoteSearch(ctx, true),
    refresh: () => runImmediateNoteSearch(ctx, false),
    retriggerSearch: () => runImmediateNoteSearch(ctx, true),
    loadMore: () => executeSearchLoadMore(ctx),
    clear: () => {
      if (ctx.keyword.value !== '') {
        ctx.keyword.value = ''
      }
      resetSearchRuntimeState(ctx)
    },
  }
}
