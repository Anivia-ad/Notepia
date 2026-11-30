import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import {
  DEFAULT_AUTH_REDIRECT,
  LOGIN_PAGE_URL,
  REGISTER_PAGE_URL,
  buildAuthPageUrl,
  getCurrentPageRedirectPath,
  isAuthSubpackageRoute,
  isTabBarUrl,
  navigateAfterAuth,
  resolveAuthRedirectOption,
  sanitizeAuthRedirect,
  stripUrlQuery,
  switchAuthPage,
} from '@/utils/authRedirect'

describe('authRedirect utilities', () => {
  let uniMock: UniMockController
  let originalGetCurrentPages: unknown

  beforeEach(() => {
    uniMock = installUniMock()
    originalGetCurrentPages = (globalThis as { getCurrentPages?: unknown }).getCurrentPages
  })

  afterEach(() => {
    Object.defineProperty(globalThis, 'getCurrentPages', {
      value: originalGetCurrentPages,
      writable: true,
      configurable: true,
    })
  })

  it('sanitizes redirect paths and blocks external URLs, protocol-relative, traversal, /admin, and /subpackages/auth', () => {
    expect(sanitizeAuthRedirect('/pages/notes/index?tab=1')).toBe('/pages/notes/index?tab=1')
    expect(sanitizeAuthRedirect('/subpackages/note/detail?id=42')).toBe(
      '/subpackages/note/detail?id=42',
    )

    expect(sanitizeAuthRedirect('')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect(undefined)).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('https://evil.com/phish')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('http://localhost:8080/pages/notes/index')).toBe(
      DEFAULT_AUTH_REDIRECT,
    )
    expect(sanitizeAuthRedirect('javascript:alert(1)')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('//evil.com/steal')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/\\evil.com')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/pages/../admin/users')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/pages/%2e%2e/admin/users')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/pages/notes%0d%0a/index')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/pages/notes%00/index')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/Pages/Mine/Index?Tab=Foo')).toBe('/pages/mine/index?Tab=Foo')
    expect(sanitizeAuthRedirect('/admin')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/ADMIN/courses')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/unknown/path')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/login')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/subpackages/auth/login')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(sanitizeAuthRedirect('/subpackages/auth/register?redirect=/pages/mine/index')).toBe(
      DEFAULT_AUTH_REDIRECT,
    )

    expect(resolveAuthRedirectOption(encodeURIComponent('/subpackages/note/detail?id=12'))).toBe(
      '/subpackages/note/detail?id=12',
    )
    expect(resolveAuthRedirectOption('/subpackages/note/detail?q=100%25&tag=A%2B')).toBe(
      '/subpackages/note/detail?q=100%25&tag=A%2B',
    )
    expect(resolveAuthRedirectOption('/pages/notes/index?q=50%')).toBe('/pages/notes/index?q=50%')
    expect(resolveAuthRedirectOption(encodeURIComponent('https://evil.com'))).toBe('')
    expect(resolveAuthRedirectOption('%E0%A4%A')).toBe('')
  })

  it('identifies TabBar routes, auth subpackage routes, and builds auth URLs safely', () => {
    expect(stripUrlQuery('/pages/notes/index?courseId=5#top')).toBe('/pages/notes/index')
    expect(isTabBarUrl('/pages/courses/index?from=login')).toBe(true)
    expect(isTabBarUrl('/Pages/Mine/Index')).toBe(true)
    expect(isTabBarUrl('/subpackages/note/detail?id=5')).toBe(false)

    expect(isAuthSubpackageRoute('subpackages/auth/login')).toBe(true)
    expect(isAuthSubpackageRoute('/subpackages/auth/register')).toBe(true)
    expect(isAuthSubpackageRoute('/subpackages/auth/reset-password')).toBe(true)
    expect(isAuthSubpackageRoute('subpackages/note/detail')).toBe(false)

    expect(buildAuthPageUrl(LOGIN_PAGE_URL)).toBe(LOGIN_PAGE_URL)
    expect(buildAuthPageUrl(LOGIN_PAGE_URL, 'https://evil.com')).toBe(LOGIN_PAGE_URL)
    expect(buildAuthPageUrl(REGISTER_PAGE_URL, '/subpackages/note/detail?id=9')).toBe(
      '/subpackages/auth/register?redirect=%2Fsubpackages%2Fnote%2Fdetail%3Fid%3D9',
    )

    switchAuthPage(REGISTER_PAGE_URL, '/pages/mine/index')
    expect(uniMock.redirectTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/subpackages/auth/register?redirect=%2Fpages%2Fmine%2Findex',
      }),
    )

    uniMock.redirectTo.mockImplementationOnce((options) => {
      const failRes = { errMsg: 'redirectTo:fail' }
      options.fail?.(failRes)
      options.complete?.(failRes)
    })
    switchAuthPage(LOGIN_PAGE_URL, '/pages/notes/index')
    expect(uniMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/subpackages/auth/login?redirect=%2Fpages%2Fnotes%2Findex',
      }),
    )

    uniMock.redirectTo.mockImplementationOnce(() => {
      throw new Error('redirectTo sync throw')
    })
    uniMock.navigateTo.mockImplementationOnce(() => {
      throw new Error('navigateTo sync throw')
    })
    uniMock.reLaunch.mockImplementationOnce(() => {
      throw new Error('reLaunch sync throw')
    })
    expect(() => switchAuthPage(LOGIN_PAGE_URL, '/pages/mine/index')).not.toThrow()
  })

  it('extracts current page redirect path while ignoring auth subpackage pages', () => {
    Object.defineProperty(globalThis, 'getCurrentPages', {
      value: () => [{ route: 'subpackages/note/detail', options: { id: '42', tab: 'ai' } }],
      writable: true,
      configurable: true,
    })
    expect(getCurrentPageRedirectPath()).toBe('/subpackages/note/detail?id=42&tab=ai')

    Object.defineProperty(globalThis, 'getCurrentPages', {
      value: () => [
        { route: 'subpackages/auth/register', options: { redirect: '/pages/mine/index' } },
      ],
      writable: true,
      configurable: true,
    })
    expect(getCurrentPageRedirectPath()).toBeNull()
  })

  it('navigates after auth via switchTab for TabBar pages (without query) and navigateBack/redirectTo for non-TabBar pages', () => {
    navigateAfterAuth('/pages/mine/index?from=401')
    expect(uniMock.switchTab).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/pages/mine/index' }),
    )

    uniMock.switchTab.mockClear()
    navigateAfterAuth('https://evil.com')
    expect(uniMock.switchTab).toHaveBeenCalledWith(
      expect.objectContaining({ url: DEFAULT_AUTH_REDIRECT }),
    )

    // 上一页匹配目标非 TabBar 页时走 navigateBack
    Object.defineProperty(globalThis, 'getCurrentPages', {
      value: () => [
        { route: 'subpackages/note/detail', options: { id: '42', from: 'notes' } },
        { route: 'subpackages/auth/login' },
      ],
      writable: true,
      configurable: true,
    })
    navigateAfterAuth('/subpackages/note/detail?from=notes&id=42')
    expect(uniMock.navigateBack).toHaveBeenCalledWith(expect.objectContaining({ delta: 1 }))
    expect(uniMock.redirectTo).not.toHaveBeenCalled()

    // 上一页参数不匹配时走 redirectTo
    uniMock.navigateBack.mockClear()
    navigateAfterAuth('/subpackages/note/detail?id=99')
    expect(uniMock.navigateBack).not.toHaveBeenCalled()
    expect(uniMock.redirectTo).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/subpackages/note/detail?id=99' }),
    )
  })
})
