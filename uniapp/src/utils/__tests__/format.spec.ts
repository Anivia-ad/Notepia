import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import {
  formatAuthorName,
  formatCompactNumber,
  formatDisplayDate,
  parseSafeDate,
} from '@/utils/format'
import {
  NAVIGATE_LOCK_FALLBACK_MS,
  NOTE_DETAIL_PAGE_URL,
  NOTES_TAB_URL,
  navigateToNoteDetail,
  resetNavigationLock,
  switchToNotesTab,
} from '@/utils/navigation'
import {
  buildNoteSearchSnippet,
  excerptText,
  normalizeMarkdownText,
} from '@/utils/noteSearchSnippet'

describe('format, snippet, and navigation utilities', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    resetNavigationLock()
  })

  afterEach(() => {
    resetNavigationLock()
    vi.useRealTimers()
  })

  it('parseSafeDate and formatDisplayDate support iOS-incompatible dates and reject invalid calendar rollovers', () => {
    const parsedSpace = parseSafeDate('2026-05-20 14:30:05')
    expect(parsedSpace).not.toBeNull()
    expect(parsedSpace?.getFullYear()).toBe(2026)
    expect(parsedSpace?.getMonth()).toBe(4)
    expect(parsedSpace?.getDate()).toBe(20)
    expect(parsedSpace?.getHours()).toBe(14)

    expect(formatDisplayDate('2026-05-20 14:30:05')).toBe('2026/05/20')
    expect(formatDisplayDate('2026-05-09 08:01:02.5')).toBe('2026/05/09')
    expect(formatDisplayDate('2026-05-20T14:30:00')).toBe('2026/05/20')
    expect(formatDisplayDate('2026-05-20T14:30:00+08:00')).toBe('2026/05/20')
    expect(formatDisplayDate('2026-05-20T14:30:00+0800')).toBe('2026/05/20')
    expect(formatDisplayDate('2026-05-20')).toBe('2026/05/20')
    expect(formatDisplayDate('2026/05/20 08:00:00')).toBe('2026/05/20')
    expect(formatDisplayDate('2024-02-29 12:00:00')).toBe('2024/02/29')
    expect(formatDisplayDate(new Date(2026, 4, 20))).toBe('2026/05/20')

    expect(parseSafeDate('2026-02-29 12:00:00')).toBeNull()
    expect(parseSafeDate('2026-02-31 12:00:00')).toBeNull()
    expect(parseSafeDate('2026-02-31T12:00:00Z')).toBeNull()
    expect(parseSafeDate('2026-02-31T12:00:00+08:00')).toBeNull()
    expect(parseSafeDate('2026-05-20 25:00:00')).toBeNull()
    expect(formatDisplayDate('2026-02-31T12:00:00Z')).toBe('时间未知')
    expect(formatDisplayDate(null)).toBe('时间未知')
    expect(formatDisplayDate(undefined)).toBe('时间未知')
    expect(formatDisplayDate('   ')).toBe('时间未知')
    expect(formatDisplayDate('not-a-date', '未知')).toBe('未知')
  })

  it('formatAuthorName prefers trimmed nickname and falls back to username or default', () => {
    expect(formatAuthorName({ nickname: '  林同学  ', username: 'linus' })).toBe('林同学')
    expect(formatAuthorName({ nickname: '   ', username: 'linus' })).toBe('linus')
    expect(formatAuthorName({ nickname: null, username: 'alice' })).toBe('alice')
    expect(formatAuthorName({ username: 'bob' })).toBe('bob')
    expect(formatAuthorName({ nickname: '', username: '   ' })).toBe('匿名同学')
  })

  it('formatCompactNumber formats counts cleanly and transitions smoothly around 10k', () => {
    expect(formatCompactNumber(0)).toBe('0')
    expect(formatCompactNumber(999)).toBe('999')
    expect(formatCompactNumber(1000)).toBe('1.0k')
    expect(formatCompactNumber(9949)).toBe('9.9k')
    expect(formatCompactNumber(9950)).toBe('1.0万')
    expect(formatCompactNumber(9999)).toBe('1.0万')
    expect(formatCompactNumber(12500)).toBe('1.3万')
    expect(formatCompactNumber(-5)).toBe('0')
    expect(formatCompactNumber(Number.NaN)).toBe('0')
  })

  it('normalizeMarkdownText and buildNoteSearchSnippet preserve hyphenated/code matches and avoid duplicating title', () => {
    const rawMarkdown = [
      '# 第一章 绪论',
      '',
      '这是一段包含 **uni-app**、UTF-8、`C#`、O(n) 与 [参考链接](https://example.com) 的正文，还带有图片 ![配图](a.png)。',
      '',
      '```ts',
      'const binarySearchTree = true',
      '```',
      '',
      '另外介绍红黑树与 B+ 树在数据库索引中的应用场景。',
    ].join('\n')

    const cleaned = normalizeMarkdownText(rawMarkdown)
    expect(cleaned).not.toContain('```')
    expect(cleaned).not.toContain('https://example.com')
    expect(cleaned).toContain('uni-app')
    expect(cleaned).toContain('UTF-8')
    expect(cleaned).toContain('C#')
    expect(cleaned).toContain('O(n)')
    expect(cleaned).toContain('binarySearchTree')
    expect(cleaned).toContain('参考链接')

    expect(
      buildNoteSearchSnippet({ title: '跨端笔记', content: rawMarkdown }, 'uni-app'),
    ).toContain('uni-app')
    expect(
      buildNoteSearchSnippet({ title: '跨端笔记', content: rawMarkdown }, 'binarySearchTree'),
    ).toContain('binarySearchTree')
    expect(buildNoteSearchSnippet({ title: '跨端笔记', content: rawMarkdown }, '红黑树')).toContain(
      '红黑树',
    )

    const titleOnlyMatch = buildNoteSearchSnippet(
      {
        title: '操作系统内存管理总结',
        content: '分页与分段机制基础介绍。',
      },
      '内存管理',
    )
    expect(titleOnlyMatch).toBe('分页与分段机制基础介绍。')
    expect(titleOnlyMatch).not.toContain('操作系统内存管理总结')

    expect(buildNoteSearchSnippet({ title: '仅标题笔记', content: '   ' }, '标题')).toBe('')
    expect(excerptText('示例正文内容', Number.NaN)).toBe('示例正文内容')
    expect(excerptText('示例正文内容', 9999)).toBe('示例正文内容')

    const prefixSnippet = buildNoteSearchSnippet(
      {
        title: '高数笔记',
        content: '泰勒展开与拉格朗日中值定理详细推导过程如下。'.repeat(4),
      },
      '定理',
    )
    expect(prefixSnippet.endsWith('...')).toBe(true)
  })

  it('navigateToNoteDetail and switchToNotesTab guard invalid ids, double-taps, and async/sync failures', () => {
    vi.useFakeTimers()

    expect(navigateToNoteDetail(42)).toBe(true)
    expect(uniMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({ url: `${NOTE_DETAIL_PAGE_URL}?id=42` }),
    )

    expect(navigateToNoteDetail(0)).toBe(false)
    expect(navigateToNoteDetail(-1)).toBe(false)
    expect(navigateToNoteDetail(1.5)).toBe(false)
    expect(navigateToNoteDetail(Number.NaN)).toBe(false)
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(1)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '笔记编号无效',
      icon: 'none',
    })

    // 模拟导航尚未完成时的快速连击去重
    uniMock.navigateTo.mockImplementationOnce(() => {})
    expect(navigateToNoteDetail(55)).toBe(true)
    expect(navigateToNoteDetail(55)).toBe(false)
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(NAVIGATE_LOCK_FALLBACK_MS)
    expect(navigateToNoteDetail(55)).toBe(true)
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(3)

    uniMock.showToast.mockClear()
    uniMock.navigateTo.mockImplementationOnce((opts) => {
      opts.fail?.({ errMsg: 'navigateTo:fail' })
    })
    expect(navigateToNoteDetail(9)).toBe(true)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '暂时无法打开笔记详情，请稍后重试',
      icon: 'none',
    })

    uniMock.showToast.mockClear()
    uniMock.navigateTo.mockImplementationOnce(() => {
      throw new Error('unexpected error')
    })
    expect(navigateToNoteDetail(10)).toBe(false)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '暂时无法打开笔记详情，请稍后重试',
      icon: 'none',
    })

    expect(switchToNotesTab()).toBe(true)
    expect(uniMock.switchTab).toHaveBeenCalledWith(expect.objectContaining({ url: NOTES_TAB_URL }))

    uniMock.showToast.mockClear()
    const onFailAsync = vi.fn()
    uniMock.switchTab.mockImplementationOnce((opts) => {
      opts.fail?.({ errMsg: 'switchTab:fail' })
    })
    expect(switchToNotesTab({ onFail: onFailAsync })).toBe(true)
    expect(onFailAsync).toHaveBeenCalledTimes(1)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '切换页面失败，请稍后重试',
      icon: 'none',
    })

    uniMock.showToast.mockClear()
    const onFailSync = vi.fn()
    uniMock.switchTab.mockImplementationOnce(() => {
      throw new Error('switch fail')
    })
    expect(switchToNotesTab({ onFail: onFailSync })).toBe(false)
    expect(onFailSync).toHaveBeenCalledTimes(1)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '切换页面失败，请稍后重试',
      icon: 'none',
    })
  })
})
