import { createApp, h, nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SearchResultsPanel from '../SearchResultsPanel'
import styles from '../SearchResultsPanel.module.css'
import type { NoteSearchItem } from '@/types/note'

interface MountOptions {
  loading?: boolean
  error?: string
  results?: Array<{ note: NoteSearchItem; snippet: string }>
  total?: number
  page?: number
  pageSize?: number
  keyword?: string
  activeIndex?: number
  onSelect?: (id: number) => void
  onRetry?: () => void
  onClear?: () => void
  onActiveChange?: (index: number) => void
  onUpdatePage?: (page: number) => void
}

const sampleNotes: Array<{ note: NoteSearchItem; snippet: string }> = [
  {
    note: {
      id: 11,
      title: '修改个人信息技术报告 <script>alert(1)</script>',
      courseId: 1,
      courseName: '软件工程',
      userId: 5,
      username: 'ami',
      nickname: '阿米',
      viewCount: 128,
      createTime: '2026-12-01T09:00:00',
      content: '修改个人信息功能属于个人中心的一部分。',
    },
    snippet: '修改个人信息功能属于个人中心的一部分。',
  },
  {
    note: {
      id: 12,
      title: '个人中心安全设置技术报告',
      courseId: 1,
      courseName: '软件工程',
      userId: 6,
      username: 'linxi',
      nickname: null,
      viewCount: 64,
      createTime: '2026-12-01T10:00:00',
      content: '用于管理用户账号安全能力。',
    },
    snippet: '用于管理用户账号安全能力。',
  },
]

const activeCleanups: Array<() => void> = []

function mountPanel(options: MountOptions = {}) {
  const container = document.createElement('div')
  document.body.appendChild(container)

  const app = createApp({
    render() {
      return h(SearchResultsPanel, {
        loading: options.loading ?? false,
        error: options.error ?? '',
        results: options.results ?? sampleNotes,
        total: options.total ?? 2,
        page: options.page ?? 1,
        pageSize: options.pageSize ?? 6,
        keyword: options.keyword ?? '个人',
        activeIndex: options.activeIndex ?? 0,
        onSelect: options.onSelect,
        onRetry: options.onRetry,
        onClear: options.onClear,
        onActiveChange: options.onActiveChange,
        'onUpdate:page': options.onUpdatePage,
      })
    },
  })

  app.mount(container)
  activeCleanups.push(() => {
    app.unmount()
    container.remove()
  })

  return container
}

afterEach(() => {
  while (activeCleanups.length > 0) {
    activeCleanups.pop()?.()
  }
})

describe('SearchResultsPanel', () => {
  it('renders loading skeleton with progressbar role', () => {
    const container = mountPanel({ loading: true, results: [], total: 0 })
    const progress = container.querySelector('[role="progressbar"]')
    expect(progress).not.toBeNull()
    expect(progress?.getAttribute('aria-busy')).toBe('true')
  })

  it('renders error alert and emits retry on action click', async () => {
    const onRetry = vi.fn()
    const container = mountPanel({ error: '搜索请求超时', results: [], total: 0, onRetry })

    const alert = container.querySelector('[role="alert"]')
    expect(alert?.textContent).toContain('搜索请求超时')

    const retryButton = container.querySelector('button')
    expect(retryButton?.textContent).toContain('重新搜索')
    retryButton?.click()
    await nextTick()
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('renders contextual empty state and emits clear on action click', async () => {
    const onClear = vi.fn()
    const container = mountPanel({ results: [], total: 0, keyword: '不存在', onClear })

    const status = container.querySelector('[role="status"]')
    expect(status?.textContent).toContain('未找到与「不存在」匹配的笔记')

    const clearButton = container.querySelector('button')
    expect(clearButton?.textContent).toContain('清空搜索')
    clearButton?.click()
    await nextTick()
    expect(onClear).toHaveBeenCalledTimes(1)
  })

  it('renders semantic list with CSS module classes, author fallback, safe marks, and emits', async () => {
    const onSelect = vi.fn()
    const onActiveChange = vi.fn()
    const container = mountPanel({ onSelect, onActiveChange, activeIndex: 1 })

    const list = container.querySelector('ul[role="list"]')
    expect(list).not.toBeNull()
    expect(list?.className).toContain(styles.list)

    const buttons = container.querySelectorAll('li > button')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]?.className).toContain(styles.result)
    expect(buttons[1]?.className).toContain(styles.resultActive)

    // Prefers nickname when present, falls back to username
    expect(buttons[0]?.textContent).toContain('软件工程')
    expect(buttons[0]?.textContent).toContain('阿米')
    expect(buttons[0]?.textContent).toContain('浏览 128')
    expect(buttons[1]?.textContent).toContain('linxi')

    // Escapes raw HTML safely while highlighting keyword with <mark>
    expect(container.querySelector('script')).toBeNull()
    const marks = container.querySelectorAll('mark')
    expect(marks.length).toBeGreaterThan(0)
    expect(marks[0]?.textContent).toBe('个人')

    buttons[1]?.dispatchEvent(new Event('pointerenter'))
    expect(onActiveChange).toHaveBeenCalledWith(1)

    buttons[0]?.click()
    await nextTick()
    expect(onSelect).toHaveBeenCalledWith(11)
  })

  it('renders pagination when total exceeds pageSize and emits update:page', async () => {
    const onUpdatePage = vi.fn()
    const container = mountPanel({ total: 12, page: 1, pageSize: 6, onUpdatePage })

    expect(container.textContent).toContain('共找到 12 篇笔记')
    expect(container.textContent).toContain('第 1 / 2 页')

    const pageTwoButton = Array.from(container.querySelectorAll('.el-pager li')).find(
      (item) => item.textContent?.trim() === '2',
    )
    expect(pageTwoButton).toBeDefined()
    pageTwoButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect(onUpdatePage).toHaveBeenCalledWith(2)
  })
})
