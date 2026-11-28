import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCoursesPage } from '@/composables/useCoursesPage'
import { formatLoadMoreRetryText, useNotesPage } from '@/composables/useNotesPage'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { Course } from '@/types/course'
import { buildNoteEditorUrl, navigateToNoteEditor, resetNavigationLock } from '@/utils/navigation'

const sampleCourses: Course[] = [
  {
    id: 5,
    name: '操作系统',
    department: '计算机科学与技术学院',
    createTime: '2026-05-01 10:00:00',
    updateTime: '2026-05-01 10:00:00',
    noteCount: 2,
  },
  {
    id: 14,
    name: '软件工程',
    department: '软件学院',
    createTime: '2026-05-01 10:00:00',
    updateTime: '2026-05-01 10:00:00',
    noteCount: 0,
  },
  {
    id: 21,
    name: '操作系统',
    department: '演示学院',
    createTime: '2026-05-01 10:00:00',
    updateTime: '2026-05-01 10:00:00',
    noteCount: 1,
  },
]

describe('useCoursesPage and useNotesPage orchestration', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    setActivePinia(createPinia())
    resetNavigationLock()
    vi.useFakeTimers()
  })

  afterEach(() => {
    resetNavigationLock()
    vi.useRealTimers()
  })

  it('courses page hands off selected course to notes page, clears search, and rolls back on switchTab failure', async () => {
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: sampleCourses },
        })
        return
      }

      if (options.url.startsWith('/api/note/search')) {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              total: 1,
              rows: [
                {
                  id: 201,
                  title: '搜索命中笔记',
                  content: '正文内容',
                  courseId: 5,
                  courseName: '操作系统',
                  userId: 1,
                  username: 'alice',
                  viewCount: 3,
                  createTime: '2026-05-10 10:00:00',
                },
              ],
            },
          },
        })
        return
      }

      options.success?.({
        statusCode: 200,
        data: {
          code: 1,
          message: 'ok',
          data: {
            total: 1,
            rows: [
              {
                id: 11,
                title: '进程调度实验',
                courseId: 5,
                courseName: '操作系统',
                userId: 2,
                username: 'bob',
                nickname: '鲍同学',
                viewCount: 18,
                createTime: '2026-05-12 09:30:00',
              },
            ],
          },
        },
      })
    })

    const scope = effectScope()
    const coursesPage = scope.run(() => useCoursesPage())!
    const notesPage = scope.run(() => useNotesPage())!
    const filterStore = useNoteFilterStore()

    await coursesPage.loadCourses()
    expect(coursesPage.courses.value).toHaveLength(3)
    expect(coursesPage.totalCourseCount.value).toBe(3)
    expect(coursesPage.departmentOptions.value.map((d) => d.shortName)).toEqual([
      '计科学院',
      '软件学院',
      '演示学院',
    ])

    // 停留在软件学院时输入「操作系统」，仍自动跨全部院系匹配两门同名课程
    coursesPage.handleSelectDepartment('软件学院')
    expect(coursesPage.filteredCourses.value.map((c) => c.id)).toEqual([14])
    coursesPage.keyword.value = '操作系统'
    expect(coursesPage.isSearching.value).toBe(true)
    expect(coursesPage.filteredCourses.value.map((c) => c.id)).toEqual([5, 21])
    coursesPage.handleClearSearch()
    expect(coursesPage.filteredCourses.value.map((c) => c.id)).toEqual([14])
    coursesPage.keyword.value = '不存在课程'
    coursesPage.handleResetFilters()
    expect(coursesPage.keyword.value).toBe('')
    expect(coursesPage.selectedDepartment.value).toBeNull()
    expect(coursesPage.filteredCourses.value).toHaveLength(3)

    // 非法课程 ID 禁止切换 Tab
    expect(coursesPage.handleSelectCourse({ ...sampleCourses[0]!, id: 0 })).toBe(false)
    expect(uniMock.switchTab).not.toHaveBeenCalled()

    // switchTab 失败时回滚 pendingCourseId
    uniMock.switchTab.mockImplementationOnce((opts) => {
      opts.fail?.({ errMsg: 'switchTab:fail' })
    })
    coursesPage.handleSelectCourse(sampleCourses[0]!)
    expect(filterStore.pendingCourseId).toBeUndefined()

    // 正常点击课程并切 Tab：笔记页消费 pendingCourseId 并清空原有搜索
    notesPage.keyword.value = '进程'
    await vi.advanceTimersByTimeAsync(350)
    expect(notesPage.isSearchActive.value).toBe(true)

    coursesPage.handleSelectCourse(sampleCourses[0]!)
    expect(uniMock.switchTab).toHaveBeenCalledTimes(2)
    expect(filterStore.pendingCourseId).toBe(5)

    notesPage.handleShow()
    await vi.runAllTicks()
    await Promise.resolve()

    expect(notesPage.isSearchActive.value).toBe(false)
    expect(notesPage.selectedCourseId.value).toBe(5)
    expect(notesPage.activeCourseName.value).toBe('操作系统')
    expect(notesPage.activeCourseDepartment.value).toBe('计算机科学与技术学院')
    expect(notesPage.activeCourseDepartmentShort.value).toBe('计科学院')
    expect(notesPage.searchPlaceholder.value).toBe('在「操作系统」中搜索...')
    expect(notesPage.drawerOpen.value).toBe(false)
    expect(
      uniMock.request.mock.calls.some(
        ([req]) => req.url === '/api/note?page=1&pageSize=10&courseId=5&sort=latest',
      ),
    ).toBe(true)

    scope.stop()
  })

  it('refreshes regular list when notesDirty was consumed in search mode and search is later cleared', async () => {
    let listFetchCount = 0
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: sampleCourses },
        })
        return
      }

      if (options.url.startsWith('/api/note/search')) {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: { total: 0, rows: [] },
          },
        })
        return
      }

      listFetchCount += 1
      options.success?.({
        statusCode: 200,
        data: {
          code: 1,
          message: 'ok',
          data: {
            total: 1,
            rows: [
              {
                id: listFetchCount,
                title: `第${listFetchCount}次拉取`,
                courseId: 5,
                courseName: '操作系统',
                userId: 1,
                username: 'alice',
                viewCount: 1,
                createTime: '2026-05-12 09:30:00',
              },
            ],
          },
        },
      })
    })

    const scope = effectScope()
    const notesPage = scope.run(() => useNotesPage())!
    const filterStore = useNoteFilterStore()

    notesPage.handleShow()
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.noteItems.value[0]?.title).toBe('第1次拉取')

    notesPage.handleSearchSubmit('死锁')
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.isSearchActive.value).toBe(true)

    filterStore.markNotesDirty()
    notesPage.handleShow()
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.regularListStale.value).toBe(true)

    notesPage.handleClearSearch()
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.regularListStale.value).toBe(false)
    expect(notesPage.noteItems.value[0]?.title).toBe('第2次拉取')

    scope.stop()
  })

  it('always stops pullDownRefresh in finally, shows toast when refresh fails on populated list, and gates failed reachBottom', async () => {
    let failNotes = false
    let failSearch = false
    let failCourses = false

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        if (failCourses) {
          options.fail?.({ errMsg: 'request:fail timeout' })
          return
        }
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: sampleCourses },
        })
        return
      }

      if (options.url.startsWith('/api/note/search')) {
        if (failSearch) {
          options.fail?.({ errMsg: 'request:fail timeout' })
          return
        }
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              total: 1,
              rows: [
                {
                  id: 300,
                  title: '搜索结果',
                  content: '内容',
                  courseId: 5,
                  courseName: '操作系统',
                  userId: 1,
                  username: 'alice',
                  viewCount: 5,
                  createTime: '2026-05-12 09:30:00',
                },
              ],
            },
          },
        })
        return
      }

      if (failNotes) {
        options.fail?.({ errMsg: 'request:fail timeout' })
        return
      }

      options.success?.({
        statusCode: 200,
        data: {
          code: 1,
          message: 'ok',
          data: {
            total: 25,
            rows: [
              {
                id: 1,
                title: '常规笔记',
                courseId: 5,
                courseName: '操作系统',
                userId: 1,
                username: 'alice',
                viewCount: 5,
                createTime: '2026-05-12 09:30:00',
              },
            ],
          },
        },
      })
    })

    const scope = effectScope()
    const coursesPage = scope.run(() => useCoursesPage())!
    const notesPage = scope.run(() => useNotesPage())!

    await coursesPage.loadCourses()
    failCourses = true
    await coursesPage.handlePullDownRefresh()
    expect(uniMock.stopPullDownRefresh).toHaveBeenCalledTimes(1)

    notesPage.handleShow()
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.noteItems.value).toHaveLength(1)

    // 有数据时下拉刷新失败，提示 toast 且停止刷新动画
    uniMock.showToast.mockClear()
    failNotes = true
    await notesPage.handlePullDownRefresh()
    expect(uniMock.stopPullDownRefresh).toHaveBeenCalledTimes(2)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '请求超时，请稍后重试',
      icon: 'none',
    })

    // 触底加载失败后，再次滚动触底不重复请求，直到点击重试
    const callsBeforeReach = uniMock.request.mock.calls.length
    notesPage.handleReachBottom()
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.noteLoadMoreError.value).toBe('请求超时，请稍后重试')
    expect(formatLoadMoreRetryText(notesPage.noteLoadMoreError.value)).toBe(
      '请求超时，请稍后重试，点击重试',
    )
    expect(uniMock.request.mock.calls.length).toBe(callsBeforeReach + 1)

    notesPage.handleReachBottom()
    await vi.advanceTimersByTimeAsync(10)
    expect(uniMock.request.mock.calls.length).toBe(callsBeforeReach + 1)

    // 搜索态下下拉刷新失败也必调 stopPullDownRefresh 并提示 toast
    notesPage.handleSearchSubmit('搜索')
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.searchResults.value).toHaveLength(1)

    uniMock.showToast.mockClear()
    failSearch = true
    await notesPage.handlePullDownRefresh()
    expect(uniMock.stopPullDownRefresh).toHaveBeenCalledTimes(3)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '请求超时，请稍后重试',
      icon: 'none',
    })

    scope.stop()
  })

  it('handles publish entry on notes plaza for anonymous modal/rollback and logged-in courseId forwarding', async () => {
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: sampleCourses },
        })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: { total: 0, rows: [] } },
      })
    })

    const scope = effectScope()
    const authStore = useAuthStore()
    const notesPage = scope.run(() => useNotesPage())!

    notesPage.handleSelectCourse(5, '操作系统')
    await vi.advanceTimersByTimeAsync(10)

    // 匿名取消留在广场
    uniMock.showModal.mockImplementationOnce((options) => {
      expect(options.confirmColor).toBe('#c96442')
      options.success?.({ confirm: false, cancel: true })
    })
    expect(notesPage.handlePublishNote()).toBe(false)
    expect(uniMock.navigateTo).not.toHaveBeenCalled()
    expect(authStore.pendingRedirect).toBe('')

    // 匿名确认但 navigateTo 失败时清空 pendingRedirect
    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: true, cancel: false })
    })
    uniMock.navigateTo.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'navigateTo:fail' })
    })
    notesPage.handlePublishNote()
    expect(authStore.pendingRedirect).toBe('')

    // 匿名确认成功写入 pendingRedirect 并带 courseId=5 跳转登录
    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: true, cancel: false })
    })
    notesPage.handlePublishNote()
    expect(authStore.pendingRedirect).toBe('/subpackages/note/editor?courseId=5')
    expect(uniMock.navigateTo).toHaveBeenLastCalledWith(
      expect.objectContaining({
        url: '/subpackages/auth/login?redirect=%2Fsubpackages%2Fnote%2Feditor%3FcourseId%3D5',
      }),
    )

    // 已登录时无论常规或课内搜索态，选定课程均预填 courseId=5；清空课程后不带 courseId
    authStore.setLoginUser({
      token: 'jwt-linxi',
      userId: 9,
      username: 'linxi',
      email: 'linxi@campus.edu',
      role: 0,
      avatar: null,
      nickname: '林溪',
    })
    expect(notesPage.handlePublishNote()).toBe(true)
    expect(uniMock.navigateTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: '/subpackages/note/editor?courseId=5' }),
    )

    notesPage.handleSearchSubmit('调度')
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.handlePublishNote()).toBe(true)
    expect(uniMock.navigateTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: '/subpackages/note/editor?courseId=5' }),
    )

    notesPage.handleExpandSearchToAllCourses()
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.selectedCourseId.value).toBeNull()
    expect(notesPage.keyword.value).toBe('调度')
    expect(notesPage.handlePublishNote()).toBe(true)
    expect(uniMock.navigateTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: '/subpackages/note/editor' }),
    )

    scope.stop()
  })

  it('supports orthogonal sort, course drawer switching, and coursesDirty count sync', async () => {
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: sampleCourses },
        })
        return
      }
      if (options.url.startsWith('/api/note/search')) {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: { total: 0, rows: [] } },
        })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: { total: 0, rows: [] } },
      })
    })

    const scope = effectScope()
    const coursesPage = scope.run(() => useCoursesPage())!
    const notesPage = scope.run(() => useNotesPage())!
    const filterStore = useNoteFilterStore()

    notesPage.handleShow()
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.totalNoteCountFromCourses.value).toBe(3)

    // 常规列表切换「最热」
    notesPage.handleChangeSort('popular')
    await vi.advanceTimersByTimeAsync(10)
    expect(
      uniMock.request.mock.calls.some(
        ([req]) => req.url === '/api/note?page=1&pageSize=10&sort=popular',
      ),
    ).toBe(true)

    // 搜索态下通过抽屉切换课程与排序
    notesPage.handleSearchSubmit('TCP')
    await vi.advanceTimersByTimeAsync(10)
    notesPage.handleOpenCourseDrawer()
    expect(notesPage.drawerOpen.value).toBe(true)
    notesPage.handleSelectCourse(5, '操作系统')
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.drawerOpen.value).toBe(false)
    expect(
      uniMock.request.mock.calls.some(
        ([req]) =>
          req.url === '/api/note/search?keyword=TCP&page=1&pageSize=10&courseId=5&sort=popular',
      ),
    ).toBe(true)

    notesPage.handleChangeSort('latest')
    await vi.advanceTimersByTimeAsync(10)
    expect(
      uniMock.request.mock.calls.some(
        ([req]) =>
          req.url === '/api/note/search?keyword=TCP&page=1&pageSize=10&courseId=5&sort=latest',
      ),
    ).toBe(true)

    // 标脏后课程页 handleShow 静默刷新课程篇数，且失败时保留脏标记以便下次重试
    await coursesPage.loadCourses()
    coursesPage.handleSelectDepartment('软件学院')
    const callsBeforeShow = uniMock.request.mock.calls.length
    filterStore.markNotesDirty()
    coursesPage.handleShow()
    await vi.advanceTimersByTimeAsync(10)
    expect(uniMock.request.mock.calls.length).toBe(callsBeforeShow + 1)
    expect(uniMock.request.mock.calls[callsBeforeShow]?.[0].url).toBe('/api/course')

    // 若刷新后已选院系消失，自动重置 selectedDepartment
    let dropDept = true
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: dropDept ? sampleCourses.filter((c) => c.id !== 14) : sampleCourses,
          },
        })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: { total: 0, rows: [] } },
      })
    })
    await coursesPage.loadCourses()
    expect(coursesPage.selectedDepartment.value).toBeNull()
    dropDept = false

    // pendingCourseId 伴随 notesDirty 时必须强制重新拉取 /api/course，且 handleShow 关闭抽屉
    notesPage.handleOpenCourseDrawer()
    expect(notesPage.drawerOpen.value).toBe(true)
    const noteCallsBeforePending = uniMock.request.mock.calls.length
    filterStore.markNotesDirty()
    filterStore.setPendingCourseId(5, '操作系统')
    notesPage.handleShow()
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.drawerOpen.value).toBe(false)
    expect(
      uniMock.request.mock.calls
        .slice(noteCallsBeforePending)
        .some(([req]) => req.url === '/api/course'),
    ).toBe(true)

    // 搜索态下拉刷新也同步刷新课程计数
    const callsBeforePullSearch = uniMock.request.mock.calls.length
    await notesPage.handlePullDownRefresh()
    expect(
      uniMock.request.mock.calls
        .slice(callsBeforePullSearch)
        .some(([req]) => req.url === '/api/course'),
    ).toBe(true)

    // 搜索态切换课程会清空旧常规列表缓存并强制重新拉取新课程列表
    notesPage.handleSelectCourse(21, '操作系统')
    await vi.advanceTimersByTimeAsync(10)
    expect(notesPage.noteItems.value).toEqual([])
    notesPage.handleClearSearch()
    await vi.advanceTimersByTimeAsync(10)
    expect(
      uniMock.request.mock.calls.some(
        ([req]) => req.url === '/api/note?page=1&pageSize=10&courseId=21&sort=latest',
      ),
    ).toBe(true)

    scope.stop()
  })

  it('covers buildNoteEditorUrl and navigateToNoteEditor validation, lock, and failure fallback', () => {
    expect(buildNoteEditorUrl()).toBe('/subpackages/note/editor')
    expect(buildNoteEditorUrl({ courseId: 5 })).toBe('/subpackages/note/editor?courseId=5')
    expect(buildNoteEditorUrl({ id: 42, courseId: 5 })).toBe('/subpackages/note/editor?id=42')
    expect(buildNoteEditorUrl({ id: 0, courseId: -1 })).toBe('/subpackages/note/editor')

    expect(navigateToNoteEditor({ id: 0 })).toBe(false)
    expect(uniMock.showToast).toHaveBeenCalledWith({ title: '笔记编号无效', icon: 'none' })
    expect(uniMock.navigateTo).not.toHaveBeenCalled()

    uniMock.showToast.mockClear()
    uniMock.navigateTo.mockImplementationOnce(() => {
      // 模拟跳转尚未 complete，验证锁期间拦截二次点击
    })
    expect(navigateToNoteEditor({ courseId: 3 })).toBe(true)
    expect(navigateToNoteEditor({ courseId: 3 })).toBe(false)
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(1)

    resetNavigationLock()
    uniMock.navigateTo.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'navigateTo:fail' })
    })
    navigateToNoteEditor({ id: 42 })
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '暂时无法打开笔记编辑页，请稍后重试',
      icon: 'none',
    })
  })
})
