import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import router, { syncWeChatShareAfterNavigation } from '../index'
import * as wechatUtils from '@/utils/wechat'

vi.mock('@/utils/wechat', () => ({
  beginWeChatShareNavigation: vi.fn(),
  initWeChatShare: vi.fn().mockResolvedValue(undefined),
  isWeChatBrowser: vi.fn(() => true),
}))

function createRoute(overrides: Partial<RouteLocationNormalized>): RouteLocationNormalized {
  return {
    path: '/courses',
    name: 'courses',
    params: {},
    query: {},
    hash: '',
    fullPath: '/courses',
    matched: [],
    meta: {},
    redirectedFrom: undefined,
    ...overrides,
  } as RouteLocationNormalized
}

describe('router routes and WeChat share single-writer guard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(wechatUtils.isWeChatBrowser).mockReturnValue(true)
  })

  it('registers all aligned WeChat menu routes and keeps /oauth/callback accessible', () => {
    const paths = router.getRoutes().map((record) => record.path)
    expect(paths).toContain('/notes')
    expect(paths).toContain('/courses')
    expect(paths).toContain('/note/publish')
    expect(paths).toContain('/ai-chat')
    expect(paths).toContain('/mindmap')
    expect(paths).toContain('/user/my-notes')

    const oauthCallbackRoute = router.getRoutes().find((record) => record.path === '/oauth/callback')
    expect(oauthCallbackRoute?.meta.publicOnly).toBeFalsy()

    const noteDetailRoute = router.getRoutes().find((record) => record.path === '/notes/:id')
    expect(noteDetailRoute?.meta.customWeChatShare).toBe(true)
  })

  it('initializes default share on standard routes and defers to detail page on customWeChatShare routes', () => {
    syncWeChatShareAfterNavigation(createRoute({ path: '/courses', meta: {} }))
    expect(wechatUtils.beginWeChatShareNavigation).toHaveBeenCalledTimes(1)
    expect(wechatUtils.initWeChatShare).toHaveBeenCalledTimes(1)

    vi.clearAllMocks()
    syncWeChatShareAfterNavigation(
      createRoute({ path: '/notes/12', meta: { customWeChatShare: true } }),
    )
    expect(wechatUtils.beginWeChatShareNavigation).toHaveBeenCalledTimes(1)
    expect(wechatUtils.initWeChatShare).not.toHaveBeenCalled()

    vi.clearAllMocks()
    syncWeChatShareAfterNavigation(createRoute({ path: '/courses' }), new Error('aborted'))
    expect(wechatUtils.beginWeChatShareNavigation).not.toHaveBeenCalled()
    expect(wechatUtils.initWeChatShare).not.toHaveBeenCalled()
  })
})
