import { createApp, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus from 'element-plus'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@/App.vue'
import NoteCommentsSection from '../notes/NoteCommentsSection.vue'
import NoteAiPanel from '../notes/NoteAiPanel.vue'
import { getNoteComments } from '@/api/comment'
import { listAiMessages, listAiSessions } from '@/api/ai'
import { useAuthStore } from '@/stores/auth'

vi.mock('@/api/comment', () => ({
  getNoteComments: vi.fn().mockResolvedValue([]),
  createComment: vi.fn(),
}))

vi.mock('@/api/ai', () => ({
  listAiSessions: vi.fn().mockResolvedValue([]),
  listAiMessages: vi.fn().mockResolvedValue([]),
  createAiSession: vi.fn(),
  deleteAiSession: vi.fn(),
  streamAiChat: vi.fn(),
  generateMindmap: vi.fn(),
}))

const WECHAT_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 MicroMessenger/8.0.45'
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36'

const cleanups: Array<() => void> = []

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/courses', component: { template: '<div class="stub-view">courses</div>' } },
      { path: '/notes', component: { template: '<div class="stub-view">notes</div>' } },
      { path: '/notes/:id', component: { template: '<div class="stub-view">note-detail</div>' } },
      { path: '/ai-chat', component: { template: '<div class="stub-view">ai-chat</div>' } },
      { path: '/mindmap', component: { template: '<div class="stub-view">mindmap</div>' } },
      { path: '/note/publish', component: { template: '<div class="stub-view">publish</div>' } },
      { path: '/login', component: { template: '<div class="stub-view">login</div>' } },
      { path: '/user/personal-center', component: { template: '<div class="stub-view">pc</div>' } },
    ],
  })
}

async function mountComponent(
  component: Parameters<typeof createApp>[0],
  props: Record<string, unknown>,
  routePath: string,
  userAgent: string,
) {
  const userAgentSpy = vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent)

  const pinia = createPinia()
  setActivePinia(pinia)

  const router = createTestRouter()
  await router.push(routePath)
  await router.isReady()

  const container = document.createElement('div')
  document.body.appendChild(container)

  const app = createApp(component, props)
  app.use(pinia)
  app.use(router)
  app.use(ElementPlus)
  app.mount(container)
  await nextTick()

  cleanups.push(() => {
    app.unmount()
    container.remove()
    userAgentSpy.mockRestore()
  })

  return { container, authStore: useAuthStore() }
}

describe('WeChat H5 shell, comment, and AI panel login guidance', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('is-wechat-h5')
    delete document.documentElement.dataset.wechatH5
    vi.mocked(getNoteComments).mockResolvedValue([])
    vi.mocked(listAiSessions).mockResolvedValue([])
    vi.mocked(listAiMessages).mockResolvedValue([])
  })

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.()
    }
    localStorage.clear()
  })

  it('marks WeChat H5 shell, omits all /admin navigation links, and passes redirect to /login', async () => {
    const { container } = await mountComponent(App, {}, '/notes/88', WECHAT_UA)

    const shell = container.querySelector('.app-shell')
    expect(shell?.classList.contains('is-wechat-h5')).toBe(true)
    expect(shell?.getAttribute('data-admin-entry-allowed')).toBe('false')
    expect(document.documentElement.classList.contains('is-wechat-h5')).toBe(true)

    const allHrefs = Array.from(container.querySelectorAll('a')).map((el) =>
      el.getAttribute('href') ?? '',
    )
    expect(allHrefs.some((href) => href.includes('/admin'))).toBe(false)

    const loginLink = container.querySelector('.login-link') as HTMLAnchorElement | null
    expect(loginLink?.getAttribute('href')).toBe('/login?redirect=/notes/88')
  })

  it('shows WeChat quick-login link inside unauthenticated comment and AI panels only in WeChat', async () => {
    const commentWc = await mountComponent(
      NoteCommentsSection,
      { noteId: 88 },
      '/notes/88',
      WECHAT_UA,
    )
    const commentWcBtn = commentWc.container.querySelector(
      '[data-testid="comment-wechat-login-btn"]',
    ) as HTMLAnchorElement | null
    expect(commentWcBtn?.getAttribute('href')).toBe(
      '/api/oauth/authorize/wechat_mp?redirect=%2Fnotes%2F88',
    )

    const aiWc = await mountComponent(
      NoteAiPanel,
      { noteId: 88, mobileOpen: true },
      '/notes/88?aiTab=chat',
      WECHAT_UA,
    )
    const aiWcBtn = aiWc.container.querySelector(
      '[data-testid="ai-wechat-login-btn"]',
    ) as HTMLAnchorElement | null
    expect(aiWcBtn?.getAttribute('href')).toBe(
      '/api/oauth/authorize/wechat_mp?redirect=%2Fnotes%2F88%3FaiTab%3Dchat',
    )

    const commentDesktop = await mountComponent(
      NoteCommentsSection,
      { noteId: 88 },
      '/notes/88',
      DESKTOP_UA,
    )
    expect(commentDesktop.container.querySelector('[data-testid="comment-wechat-login-btn"]')).toBeNull()
    expect(commentDesktop.container.textContent).toContain('前往登录')

    const aiDesktop = await mountComponent(
      NoteAiPanel,
      { noteId: 88, mobileOpen: false },
      '/notes/88',
      DESKTOP_UA,
    )
    expect(aiDesktop.container.querySelector('[data-testid="ai-wechat-login-btn"]')).toBeNull()
    expect(aiDesktop.container.textContent).toContain('前往登录')
  })
})
