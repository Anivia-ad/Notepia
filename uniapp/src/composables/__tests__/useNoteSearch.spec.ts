import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useNoteSearch } from '@/composables/useNoteSearch'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { NoteSearchItem, NoteSort } from '@/types/note'
import type { PageResult } from '@/types/pageResult'

function makeSearchItem(id: number, overrides: Partial<NoteSearchItem> = {}): NoteSearchItem {
  return {
    id,
    title: `笔记标题 #${id}`,
    content: `# 第${id}章\n这里讲解 **数据结构** 与算法复杂度分析。`,
    courseId: 1,
    courseName: '数据结构',
    userId: 2,
    username: 'alice',
    viewCount: 25,
    createTime: '2026-05-20 10:00:00',
    ...overrides,
  }
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useNoteSearch', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('never calls /api/note/search for empty or whitespace keywords', async () => {
    const scope = effectScope()
    const search = scope.run(() => useNoteSearch({ pageSize: 10, debounceMs: 300 }))!

    search.keyword.value = ''
    await vi.advanceTimersByTimeAsync(500)
    search.keyword.value = '   \t\n '
    await vi.advanceTimersByTimeAsync(500)
    await search.submitSearch()
    await search.refresh()

    expect(search.isSearchActive.value).toBe(false)
    expect(uniMock.request).not.toHaveBeenCalled()

    scope.stop()
  })

  it('debounces rapid typing, ignores surrounding whitespace-only edits, and restores on clear', async () => {
    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 200,
        data: {
          code: 1,
          message: 'ok',
          data: {
            total: 1,
            rows: [makeSearchItem(7), makeSearchItem(7)],
          },
        },
      })
    })

    const scope = effectScope()
    const search = scope.run(() =>
      useNoteSearch({ pageSize: 99, debounceMs: Number.POSITIVE_INFINITY }),
    )!
    expect(search.pageSize).toBe(20)

    search.keyword.value = '数'
    await vi.advanceTimersByTimeAsync(100)
    search.keyword.value = '数据'
    await vi.advanceTimersByTimeAsync(100)
    search.keyword.value = ' 数据结构 '
    await vi.advanceTimersByTimeAsync(299)
    expect(uniMock.request).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(uniMock.request).toHaveBeenCalledTimes(1)
    expect(uniMock.request.mock.calls[0]?.[0].url).toBe(
      '/api/note/search?keyword=%E6%95%B0%E6%8D%AE%E7%BB%93%E6%9E%84&page=1&pageSize=20',
    )
    expect(uniMock.request.mock.calls[0]?.[0].url).not.toMatch(/\/api\/note\/\d+/)
    expect(search.results.value).toHaveLength(1)
    expect(search.results.value[0]?.snippet).toContain('数据结构')
    expect(search.results.value[0]?.snippet).not.toContain('**')
    expect(search.finished.value).toBe(true)

    // 添加/删除首尾空格不清空结果也不重复发请求
    search.keyword.value = '数据结构'
    await vi.advanceTimersByTimeAsync(500)
    search.keyword.value = '  数据结构  '
    await vi.advanceTimersByTimeAsync(500)
    expect(uniMock.request).toHaveBeenCalledTimes(1)
    expect(search.results.value).toHaveLength(1)

    search.clear()
    expect(search.keyword.value).toBe('')
    expect(search.isSearchActive.value).toBe(false)
    expect(search.results.value).toEqual([])
    expect(search.total.value).toBe(0)

    scope.stop()
  })

  it('supports submitSearch, refresh, and error/retry paths for page 1 and loadMore', async () => {
    let failFirst = true
    let failPageTwo = true
    let failRefresh = false

    const fetcher = vi.fn(
      async ({ page }: { keyword: string; page?: number; pageSize?: number }) => {
        if (page === 1) {
          if (failFirst) {
            failFirst = false
            throw new Error('搜索服务异常')
          }
          if (failRefresh) {
            throw new Error('刷新搜索失败')
          }
          return { total: 3, rows: [makeSearchItem(1), makeSearchItem(2)] }
        }

        if (failPageTwo) {
          failPageTwo = false
          throw new Error('加载更多搜索失败')
        }
        return { total: 3, rows: [makeSearchItem(2), makeSearchItem(3)] }
      },
    )

    const scope = effectScope()
    const search = scope.run(() =>
      useNoteSearch({
        pageSize: 2,
        debounceMs: 300,
        fetcher,
      }),
    )!

    search.keyword.value = '算法'
    await search.submitSearch()
    await vi.advanceTimersByTimeAsync(500)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(search.error.value).toBe('搜索服务异常')
    expect(search.loading.value).toBe(false)
    expect(search.results.value).toEqual([])

    await search.submitSearch()
    expect(search.error.value).toBe('')
    expect(search.results.value.map((item) => item.note.id)).toEqual([1, 2])
    expect(search.finished.value).toBe(false)

    await search.loadMore()
    expect(search.loadMoreError.value).toBe('加载更多搜索失败')
    expect(search.page.value).toBe(1)
    expect(search.results.value.map((item) => item.note.id)).toEqual([1, 2])

    await search.loadMore()
    expect(search.loadMoreError.value).toBe('')
    expect(search.page.value).toBe(2)
    expect(search.results.value.map((item) => item.note.id)).toEqual([1, 2, 3])
    expect(search.finished.value).toBe(true)

    await search.loadMore()
    expect(fetcher).toHaveBeenCalledTimes(4)

    // refresh 保留现有结果并支持失败反馈
    failRefresh = true
    await search.refresh()
    expect(search.error.value).toBe('刷新搜索失败')
    expect(search.results.value.map((item) => item.note.id)).toEqual([1, 2, 3])

    failRefresh = false
    await search.refresh()
    expect(search.error.value).toBe('')
    expect(search.page.value).toBe(1)
    expect(search.results.value.map((item) => item.note.id)).toEqual([1, 2])

    scope.stop()
  })

  it('discards stale search responses, stale loadMore rejections, and cancels timers on scope dispose', async () => {
    const slowOld = createDeferred<PageResult<NoteSearchItem>>()
    const fastNew = createDeferred<PageResult<NoteSearchItem>>()
    const staleMore = createDeferred<PageResult<NoteSearchItem>>()
    const freshAfterClear = createDeferred<PageResult<NoteSearchItem>>()

    let callCount = 0
    const fetcher = vi.fn(() => {
      callCount += 1
      if (callCount === 1) return slowOld.promise
      if (callCount === 2) return fastNew.promise
      if (callCount === 3) return staleMore.promise
      return freshAfterClear.promise
    })

    const scope = effectScope()
    const search = scope.run(() =>
      useNoteSearch({
        pageSize: 2,
        debounceMs: 300,
        fetcher,
      }),
    )!

    search.keyword.value = '旧词'
    const oldPromise = search.submitSearch()

    search.keyword.value = '新词'
    const newPromise = search.submitSearch()

    fastNew.resolve({ total: 4, rows: [makeSearchItem(88), makeSearchItem(89)] })
    await newPromise

    slowOld.reject(new Error('旧词失败'))
    await oldPromise

    expect(search.results.value.map((item) => item.note.id)).toEqual([88, 89])
    expect(search.error.value).toBe('')
    expect(search.activeKeyword.value).toBe('新词')

    const loadMorePromise = search.loadMore()
    search.keyword.value = '第三次'
    const thirdPromise = search.submitSearch()

    freshAfterClear.resolve({ total: 1, rows: [makeSearchItem(100)] })
    await thirdPromise

    staleMore.reject(new Error('过期翻页失败'))
    await loadMorePromise

    expect(search.results.value.map((item) => item.note.id)).toEqual([100])
    expect(search.loadMoreError.value).toBe('')

    search.keyword.value = '待取消'
    scope.stop()
    await vi.advanceTimersByTimeAsync(500)
    expect(fetcher).toHaveBeenCalledTimes(4)
  })

  it('forwards courseId and sort into search requests and supports retriggerSearch', async () => {
    let activeCourseId: number | null = 9
    let activeSort: NoteSort = 'popular'

    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 200,
        data: {
          code: 1,
          message: 'ok',
          data: {
            total: 2,
            rows: [makeSearchItem(10, { courseId: activeCourseId ?? 1 })],
          },
        },
      })
    })

    const scope = effectScope()
    const search = scope.run(() =>
      useNoteSearch({
        pageSize: 1,
        debounceMs: 300,
        courseId: () => activeCourseId,
        sort: () => activeSort,
      }),
    )!

    search.keyword.value = 'TCP'
    await search.submitSearch()
    expect(uniMock.request).toHaveBeenCalledTimes(1)
    expect(uniMock.request.mock.calls[0]?.[0].url).toBe(
      '/api/note/search?keyword=TCP&page=1&pageSize=1&courseId=9&sort=popular',
    )

    await search.loadMore()
    expect(uniMock.request).toHaveBeenCalledTimes(2)
    expect(uniMock.request.mock.calls[1]?.[0].url).toBe(
      '/api/note/search?keyword=TCP&page=2&pageSize=1&courseId=9&sort=popular',
    )

    activeCourseId = null
    activeSort = 'latest'
    await search.retriggerSearch()
    expect(uniMock.request).toHaveBeenCalledTimes(3)
    expect(uniMock.request.mock.calls[2]?.[0].url).toBe(
      '/api/note/search?keyword=TCP&page=1&pageSize=1&sort=latest',
    )

    scope.stop()
  })
})
