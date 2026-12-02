import { createApp, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus from 'element-plus'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LoginView from '../LoginView.vue'

const WECHAT_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 MicroMessenger/8.0.42'
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36'

const cleanups: Array<() => void> = []

async function mountLoginView(routePath: string, userAgent: string) {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent)

  const pinia = createPinia()
  setActivePinia(pinia)

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', component: LoginView },
      { path: '/register', component: { template: '<div>register</div>' } },
      { path: '/reset-password', component: { template: '<div>reset</div>' } },
      { path: '/courses', component: { template: '<div>courses</div>' } },
    ],
  })

  await router.push(routePath)
  await router.isReady()

  const container = document.createElement('div')
  document.body.appendChild(container)

  const app = createApp(LoginView)
  app.use(pinia)
  app.use(router)
  app.use(ElementPlus)
  app.mount(container)
  await nextTick()

  cleanups.push(() => {
    app.unmount()
    container.remove()
  })

  return { container }
}

describe('LoginView WeChat quick login guidance', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.()
    }
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('shows WeChat one-tap login first in MicroMessenger with sanitized redirect and no /admin entry', async () => {
    const { container } = await mountLoginView('/login?redirect=%2Fnotes%2F42%3FaiTab%3Dchat', WECHAT_UA)

    const wechatButton = container.querySelector(
      '[data-testid="wechat-quick-login-btn"]',
    ) as HTMLAnchorElement | null
    expect(wechatButton).not.toBeNull()
    expect(wechatButton?.textContent).toContain('微信一键授权登录')
    expect(wechatButton?.getAttribute('href')).toBe(
      '/api/oauth/authorize/wechat_mp?redirect=%2Fnotes%2F42%3FaiTab%3Dchat',
    )

    const formChildren = Array.from(container.querySelector('.login-form')?.children ?? [])
    const wechatIndex = formChildren.findIndex((el) => el.classList.contains('wechat-quick-login'))
    const formItemIndex = formChildren.findIndex((el) => el.classList.contains('el-form-item'))
    expect(wechatIndex).toBeGreaterThan(-1)
    expect(formItemIndex).toBeGreaterThan(wechatIndex)

    const adminLinks = Array.from(container.querySelectorAll('a')).filter((a) =>
      (a.getAttribute('href') ?? '').includes('/admin'),
    )
    expect(adminLinks).toHaveLength(0)
  })

  it('sanitizes /admin and external redirect query targets back to /courses for WeChat login', async () => {
    const adminMount = await mountLoginView('/login?redirect=%2Fadmin%2Fdashboard', WECHAT_UA)
    const adminBtn = adminMount.container.querySelector(
      '[data-testid="wechat-quick-login-btn"]',
    ) as HTMLAnchorElement | null
    expect(adminBtn?.getAttribute('href')).toBe(
      '/api/oauth/authorize/wechat_mp?redirect=%2Fcourses',
    )

    const externalMount = await mountLoginView(
      '/login?redirect=https%3A%2F%2Fevil.example%2Fsteal',
      WECHAT_UA,
    )
    const externalBtn = externalMount.container.querySelector(
      '[data-testid="wechat-quick-login-btn"]',
    ) as HTMLAnchorElement | null
    expect(externalBtn?.getAttribute('href')).toBe(
      '/api/oauth/authorize/wechat_mp?redirect=%2Fcourses',
    )
  })

  it('hides WeChat one-tap login in non-WeChat desktop browser', async () => {
    const { container } = await mountLoginView('/login?redirect=%2Fcourses', DESKTOP_UA)
    expect(container.querySelector('[data-testid="wechat-quick-login-btn"]')).toBeNull()
    expect(container.textContent).toContain('账号登录')
    expect(container.textContent).toContain('GitHub 登录')
  })
})
