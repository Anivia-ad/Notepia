import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listCourse } from '@/api/course'
import { listNote, searchNote } from '@/api/note'
import { usePagination } from '@/composables/usePagination'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { NoteListItem } from '@/types/note'
import type { PageResult } from '@/types/pageResult'

function makeNote(id: number): NoteListItem {
  return {
    id,
    title: `笔记 #${id}`,
    courseId: 1,
    courseName: '数据结构',
    userId: 10,
    username: 'linus',
    nickname: '林同学',
    viewCount: id * 10,
    createTime: '2026-05-20 12:00:00',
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

describe('usePagination and anonymous course/note APIs', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    setActivePinia(createPinia())
  })

  it('calls GET /api/course and GET /api/note anonymously, preserves config.params, and blocks blank searchNote', async () => {
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: [
              {
                id: 3,
                name: '操作系统',
                department: '计算机学院',
                createTime: '2026-05-01 09:00:00',
                updateTime: '2026-05-01 09:00:00',
              },
            ],
          },
        })
        return
      }

      options.success?.({
        statusCode: 200,
        data: {
          code: 1,
          message: 'ok',
          data: { total: 1, rows: [makeNote(101)] },
        },
      })
    })

    const courses = await listCourse()
    expect(courses).toHaveLength(1)
    expect(courses[0]?.name).toBe('操作系统')
    expect(uniMock.request.mock.calls[0]?.[0].header).toEqual({
      'Content-Type': 'application/json',
    })

    const pageData = await listNote({ page: 2, pageSize: 10, courseId: 3 })
    expect(pageData.total).toBe(1)
    expect(uniMock.request.mock.calls[1]?.[0].url).toBe('/api/note?page=2&pageSize=10&courseId=3')

    await listNote({ page: 1 }, { params: { pageSize: 15, courseId: 8 } })
    expect(uniMock.request.mock.calls[2]?.[0].url).toBe('/api/note?pageSize=15&courseId=8&page=1')

    const blankSearch = await searchNote({ keyword: '   ' })
    expect(blankSearch).toEqual({ total: 0, rows: [] })
    expect(uniMock.request).toHaveBeenCalledTimes(3)
    expect(uniMock.navigateTo).not.toHaveBeenCalled()
  })

  it('loads pages, deduplicates page 1 and page 2, handles server-capped page size, and stops on last page', async () => {
    const fetcher = vi.fn(async ({ page }: { page: number; pageSize: number }) => {
      if (page === 1) {
        return { total: 4, rows: [makeNote(1), makeNote(1), makeNote(2)] }
      }
      return { total: 4, rows: [makeNote(2), makeNote(3), makeNote(4)] }
    })

    const pagination = usePagination<NoteListItem>({
      pageSize: 10,
      getItemKey: (item) => item.id,
      fetcher,
    })

    await pagination.refresh()
    expect(pagination.items.value.map((item) => item.id)).toEqual([1, 2])
    expect(pagination.total.value).toBe(4)
    expect(pagination.finished.value).toBe(false)
    expect(pagination.hasMore.value).toBe(true)

    await pagination.loadMore()
    expect(pagination.items.value.map((item) => item.id)).toEqual([1, 2, 3, 4])
    expect(pagination.page.value).toBe(2)
    expect(pagination.finished.value).toBe(true)
    expect(pagination.hasMore.value).toBe(false)

    await pagination.loadMore()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('clears state immediately on clearBeforeLoad (pending and rejected) and handles empty/reset states', async () => {
    const deferred = createDeferred<PageResult<NoteListItem>>()
    const fetcher = vi
      .fn<() => Promise<PageResult<NoteListItem>>>()
      .mockResolvedValueOnce({ total: 2, rows: [makeNote(1), makeNote(2)] })
      .mockImplementationOnce(() => deferred.promise)
      .mockResolvedValueOnce({ total: 0, rows: [] })

    const pagination = usePagination<NoteListItem>({
      pageSize: 10,
      getItemKey: (item) => item.id,
      fetcher,
    })

    await pagination.refresh()
    expect(pagination.items.value).toHaveLength(2)
    expect(pagination.isEmpty.value).toBe(false)

    const switchingPromise = pagination.refresh({ clearBeforeLoad: true })
    expect(pagination.loading.value).toBe(true)
    expect(pagination.items.value).toEqual([])
    expect(pagination.total.value).toBe(0)
    expect(pagination.page.value).toBe(1)
    expect(pagination.initialized.value).toBe(false)
    expect(pagination.finished.value).toBe(false)

    deferred.reject(new Error('课程切换失败'))
    await switchingPromise
    expect(pagination.error.value).toBe('课程切换失败')
    expect(pagination.items.value).toEqual([])
    expect(pagination.loading.value).toBe(false)

    await pagination.refresh({ clearBeforeLoad: true })
    expect(pagination.initialized.value).toBe(true)
    expect(pagination.isEmpty.value).toBe(true)
    expect(pagination.finished.value).toBe(true)

    pagination.reset()
    expect(pagination.initialized.value).toBe(false)
    expect(pagination.isEmpty.value).toBe(false)
    expect(pagination.items.value).toEqual([])
  })

  it('preserves items on pull-down/loadMore failure, clears stale error on loadMore success, and supports retry', async () => {
    let failFirstPage = false
    let failSecondPage = true
    const fetcher = vi.fn(async ({ page }: { page: number; pageSize: number }) => {
      if (page === 1) {
        if (failFirstPage) {
          throw new Error('网络超时')
        }
        return { total: 4, rows: [makeNote(1), makeNote(2)] }
      }

      if (failSecondPage) {
        failSecondPage = false
        throw new Error('翻页失败，请重试')
      }
      return { total: 4, rows: [makeNote(3), makeNote(4)] }
    })

    const pagination = usePagination<NoteListItem>({
      pageSize: 2,
      getItemKey: (item) => item.id,
      fetcher,
    })

    await pagination.refresh()
    expect(pagination.items.value.map((item) => item.id)).toEqual([1, 2])

    failFirstPage = true
    await pagination.refresh({ isPullDown: true })
    expect(pagination.error.value).toBe('网络超时')
    expect(pagination.items.value.map((item) => item.id)).toEqual([1, 2])
    expect(pagination.refreshing.value).toBe(false)

    await pagination.loadMore()
    expect(pagination.loadMoreError.value).toBe('翻页失败，请重试')
    expect(pagination.page.value).toBe(1)

    await pagination.loadMore()
    expect(pagination.loadMoreError.value).toBe('')
    expect(pagination.error.value).toBe('')
    expect(pagination.items.value.map((item) => item.id)).toEqual([1, 2, 3, 4])
    expect(pagination.finished.value).toBe(true)
  })

  it('discards stale resolutions, stale rejections, and in-flight requests on scope dispose', async () => {
    const firstRefresh = createDeferred<PageResult<NoteListItem>>()
    const secondRefresh = createDeferred<PageResult<NoteListItem>>()
    const loadMoreDeferred = createDeferred<PageResult<NoteListItem>>()
    const thirdRefresh = createDeferred<PageResult<NoteListItem>>()
    const disposedRefresh = createDeferred<PageResult<NoteListItem>>()

    let callIndex = 0
    const fetcher = vi.fn(() => {
      callIndex += 1
      if (callIndex === 1) return firstRefresh.promise
      if (callIndex === 2) return secondRefresh.promise
      if (callIndex === 3) return loadMoreDeferred.promise
      if (callIndex === 4) return thirdRefresh.promise
      return disposedRefresh.promise
    })

    const scope = effectScope()
    const pagination = scope.run(() =>
      usePagination<NoteListItem>({
        pageSize: 2,
        getItemKey: (item) => item.id,
        fetcher,
      }),
    )!

    const p1 = pagination.refresh({ clearBeforeLoad: true })
    const p2 = pagination.refresh({ clearBeforeLoad: true })

    secondRefresh.resolve({ total: 4, rows: [makeNote(10), makeNote(11)] })
    await p2
    firstRefresh.reject(new Error('过期首页失败'))
    await p1

    expect(pagination.items.value.map((item) => item.id)).toEqual([10, 11])
    expect(pagination.error.value).toBe('')
    expect(pagination.loading.value).toBe(false)

    const pMore = pagination.loadMore()
    const p3 = pagination.refresh({ clearBeforeLoad: true })

    thirdRefresh.resolve({ total: 1, rows: [makeNote(99)] })
    await p3
    loadMoreDeferred.reject(new Error('过期翻页失败'))
    await pMore

    expect(pagination.items.value.map((item) => item.id)).toEqual([99])
    expect(pagination.loadMoreError.value).toBe('')
    expect(pagination.finished.value).toBe(true)
    expect(pagination.loadingMore.value).toBe(false)

    const pDisposed = pagination.refresh()
    scope.stop()
    disposedRefresh.resolve({ total: 1, rows: [makeNote(123)] })
    await pDisposed

    expect(pagination.items.value.map((item) => item.id)).toEqual([99])
  })
})
