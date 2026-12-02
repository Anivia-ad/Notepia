import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { get } from '@/utils/request'
import {
  beginWeChatShareNavigation,
  captureWeChatLandingUrl,
  initWeChatShare,
  isIosWeChatUserAgent,
  isWeChatBrowser,
  isWeChatDebugEnabled,
  resetWeChatShareState,
  resolveWeChatSignUrl,
  sanitizeShareDescription,
  shouldExposeAdminEntry,
  shouldShowWeChatQuickLogin,
  stripUrlHash,
  syncWeChatDocumentClass,
  type WeChatSdk,
} from '../wechat'

vi.mock('@/utils/request', () => ({
  get: vi.fn(),
}))

const mockedGet = vi.mocked(get)

function createMockWxSdk() {
  let readyCallback: (() => void) | undefined
  let errorCallback: ((err: unknown) => void) | undefined

  const sdk: WeChatSdk = {
    config: vi.fn(() => {
      queueMicrotask(() => {
        readyCallback?.()
      })
    }),
    ready: vi.fn((cb) => {
      readyCallback = cb
    }),
    error: vi.fn((cb) => {
      errorCallback = cb
    }),
    updateAppMessageShareData: vi.fn(),
    updateTimelineShareData: vi.fn(),
  }

  return {
    sdk,
    triggerError: (err: unknown) => errorCallback?.(err),
  }
}

describe('wechat pure helpers', () => {
  it('enables debug mode only when explicit flag equals true', () => {
    expect(isWeChatDebugEnabled(undefined)).toBe(false)
    expect(isWeChatDebugEnabled('')).toBe(false)
    expect(isWeChatDebugEnabled('false')).toBe(false)
    expect(isWeChatDebugEnabled('1')).toBe(false)
    expect(isWeChatDebugEnabled('true')).toBe(true)
    expect(isWeChatDebugEnabled(' TRUE ')).toBe(true)
  })

  it('strips URL hash and detects iOS WeChat user agent', () => {
    expect(stripUrlHash('https://h5.example.com/notes/12?aiTab=chat#top')).toBe(
      'https://h5.example.com/notes/12?aiTab=chat',
    )
    expect(stripUrlHash('https://h5.example.com/courses')).toBe('https://h5.example.com/courses')

    expect(
      isIosWeChatUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) MicroMessenger/8.0.42',
      ),
    ).toBe(true)
    expect(
      isIosWeChatUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) MicroMessenger/8.0.42',
      ),
    ).toBe(false)
  })

  it('resolves iOS signUrl to cached landingUrl and non-iOS signUrl to currentUrl', () => {
    expect(
      resolveWeChatSignUrl(
        'https://h5.example.com/notes/12#hash',
        'https://h5.example.com/courses#first',
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) MicroMessenger/8.0.42',
      ),
    ).toBe('https://h5.example.com/courses')

    expect(
      resolveWeChatSignUrl(
        'https://h5.example.com/notes/12#hash',
        'https://h5.example.com/courses#first',
        'Mozilla/5.0 (Linux; Android 14) MicroMessenger/8.0.42',
      ),
    ).toBe('https://h5.example.com/notes/12')
  })

  it('sanitizes Markdown into clean share plain text with fallback', () => {
    const rawMarkdown = [
      '# 线性代数核心总结',
      '',
      '> 第一章矩阵乘法与**特征值**重点复习 `A * x = lambda * x`',
      '',
      '![封面图](https://cdn.example.com/cover.png)',
      '阅读[完整讲义](https://notes.example.com/docs/1)以及 <em>重要定理</em>。',
      '',
      '```ts',
      'const secretCode = 123',
      '```',
      '~~~bash',
      'echo hidden',
      '~~~',
      '- 特征多项式',
      '| 列1 | 列2 |',
    ].join('\n')

    const sanitized = sanitizeShareDescription(rawMarkdown, 80, '默认描述')
    expect(sanitized).not.toContain('#')
    expect(sanitized).not.toContain('**')
    expect(sanitized).not.toContain('```')
    expect(sanitized).not.toContain('~~~')
    expect(sanitized).not.toContain('https://')
    expect(sanitized).not.toContain('<em>')
    expect(sanitized).toContain('线性代数核心总结')
    expect(sanitized).toContain('特征值')
    expect(sanitized).toContain('完整讲义')
    expect(sanitized).toContain('重要定理')

    expect(sanitizeShareDescription('```js\nconsole.log(1)\n```', 60, '默认描述')).toBe('默认描述')
    expect(sanitizeShareDescription('', 60, '默认描述')).toBe('默认描述')
  })

  it('determines WeChat quick-login guide, admin isolation, and document H5 class correctly', () => {
    const wechatUa = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) MicroMessenger/8.0.42'
    const chromeUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0'

    expect(isWeChatBrowser(wechatUa)).toBe(true)
    expect(isWeChatBrowser(chromeUa)).toBe(false)

    expect(shouldShowWeChatQuickLogin(false, true)).toBe(true)
    expect(shouldShowWeChatQuickLogin(true, true)).toBe(false)
    expect(shouldShowWeChatQuickLogin(false, false)).toBe(false)

    expect(shouldExposeAdminEntry(true)).toBe(false)
    expect(shouldExposeAdminEntry(false)).toBe(true)

    syncWeChatDocumentClass(true)
    expect(document.documentElement.classList.contains('is-wechat-h5')).toBe(true)
    expect(document.documentElement.dataset.wechatH5).toBe('true')

    syncWeChatDocumentClass(false)
    expect(document.documentElement.classList.contains('is-wechat-h5')).toBe(false)
    expect(document.documentElement.dataset.wechatH5).toBeUndefined()
  })
})

describe('initWeChatShare single-writer coordination', () => {
  const origin = window.location.origin

  beforeEach(() => {
    mockedGet.mockReset()
    resetWeChatShareState()
    window.history.replaceState({}, '', '/courses')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    delete window.wx
    window.history.replaceState({}, '', '/')
  })

  it('skips JSSDK requests outside WeChat browser', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Chrome/126.0')
    await initWeChatShare({ title: '测试标题' })
    expect(mockedGet).not.toHaveBeenCalled()
  })

  it('uses debug:false by default, signs iOS with landing URL while sharing current link', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) MicroMessenger/8.0.42',
    )
    captureWeChatLandingUrl(`${origin}/courses#entry`)
    window.history.replaceState({}, '', '/notes/12#section')

    const { sdk } = createMockWxSdk()
    window.wx = sdk
    mockedGet.mockResolvedValue({
      appId: 'wx-test-app',
      timestamp: 1700000000,
      nonceStr: 'nonce-1',
      url: `${origin}/courses`,
      signature: 'sig-1',
    })

    await initWeChatShare({
      title: '编译原理笔记',
      desc: '# 词法分析\n**正则文法**与 DFA',
    })
    await Promise.resolve()

    expect(mockedGet).toHaveBeenCalledWith('/wechat/jssdk/config', {
      params: { url: `${origin}/courses` },
      silentError: true,
    })
    expect(sdk.config).toHaveBeenCalledWith(
      expect.objectContaining({
        debug: false,
        appId: 'wx-test-app',
        signature: 'sig-1',
      }),
    )
    expect(sdk.updateAppMessageShareData).toHaveBeenCalledWith(
      expect.objectContaining({
        title: '编译原理笔记',
        desc: '词法分析 正则文法与 DFA',
        link: `${origin}/notes/12`,
      }),
    )
  })

  it('drops stale in-flight config response when newer share request or navigation wins', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Linux; Android 14) MicroMessenger/8.0.42',
    )
    const { sdk } = createMockWxSdk()
    window.wx = sdk

    let resolveFirst: ((val: unknown) => void) | undefined
    let resolveSecond: ((val: unknown) => void) | undefined
    mockedGet
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve
          }),
      )

    const firstCall = initWeChatShare({ title: '旧页面' })
    await Promise.resolve()
    window.history.replaceState({}, '', '/notes/99')
    beginWeChatShareNavigation()
    const secondCall = initWeChatShare({ title: '新笔记' })
    await vi.waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2))

    resolveSecond?.({
      appId: 'wx-test-app',
      timestamp: 1700000002,
      nonceStr: 'nonce-new',
      url: `${origin}/notes/99`,
      signature: 'sig-new',
    })
    await secondCall
    await Promise.resolve()

    resolveFirst?.({
      appId: 'wx-test-app',
      timestamp: 1700000001,
      nonceStr: 'nonce-old',
      url: `${origin}/courses`,
      signature: 'sig-old',
    })
    await firstCall
    await Promise.resolve()

    expect(sdk.config).toHaveBeenCalledTimes(1)
    expect(sdk.config).toHaveBeenCalledWith(expect.objectContaining({ signature: 'sig-new' }))
    expect(sdk.updateAppMessageShareData).toHaveBeenCalledWith(
      expect.objectContaining({ title: '新笔记', link: `${origin}/notes/99` }),
    )
  })

  it('reuses ready iOS wx.config without refetching signature and re-signs after wx.error', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) MicroMessenger/8.0.42',
    )
    captureWeChatLandingUrl(`${origin}/courses`)
    const { sdk, triggerError } = createMockWxSdk()
    window.wx = sdk

    mockedGet.mockResolvedValue({
      appId: 'wx-test-app',
      timestamp: 1700000003,
      nonceStr: 'nonce-3',
      url: `${origin}/courses`,
      signature: 'sig-3',
    })

    await initWeChatShare({ title: '笔记一' })
    await Promise.resolve()

    window.history.replaceState({}, '', '/notes/5')
    await initWeChatShare({ title: '笔记五' })

    expect(mockedGet).toHaveBeenCalledTimes(1)
    expect(sdk.config).toHaveBeenCalledTimes(1)
    expect(sdk.updateAppMessageShareData).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: '笔记五', link: `${origin}/notes/5` }),
    )

    triggerError({ errMsg: 'config:invalid signature' })
    await initWeChatShare({ title: '重试签名' })
    expect(mockedGet).toHaveBeenCalledTimes(2)
  })
})
