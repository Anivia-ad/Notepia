import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { LoginUser } from '@/types/user'
import { AUTH_TOKEN_KEY, AUTH_USER_KEY, getStoredToken, getStoredUser } from '@/utils/auth'
import {
  AUTH_REDIRECT_FALLBACK_MS,
  buildAuthHeaders,
  del,
  extractErrorMessage,
  get,
  handleAuthErrorStatus,
  LOGIN_PAGE_URL,
  post,
  put,
  resetAuthRedirectLock,
  resolveApiUrl,
} from '@/utils/request'

const sampleUser: LoginUser = {
  token: 'jwt-student-token',
  userId: 42,
  username: 'linus',
  email: 'linus@campus.edu',
  role: 0,
  avatar: null,
  nickname: '林同学',
}

describe('uniapp request primitives and client', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    resetAuthRedirectLock()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    resetAuthRedirectLock()
    vi.unstubAllEnvs()
    vi.useRealTimers()
  })

  it('resolveApiUrl normalizes slashes, avoids duplicate /api prefix, and preserves absolute URLs', () => {
    expect(resolveApiUrl('/course', 'http://localhost:8080/api')).toBe(
      'http://localhost:8080/api/course',
    )
    expect(resolveApiUrl('course', 'http://localhost:8080/api/')).toBe(
      'http://localhost:8080/api/course',
    )
    expect(resolveApiUrl('//course', 'http://localhost:8080/api')).toBe(
      'http://localhost:8080/api/course',
    )
    expect(resolveApiUrl('/api/course', 'http://localhost:8080/api')).toBe(
      'http://localhost:8080/api/course',
    )
    expect(resolveApiUrl('/api?foo=1', 'http://localhost:8080/api')).toBe(
      'http://localhost:8080/api?foo=1',
    )
    expect(resolveApiUrl('/api#top', 'http://localhost:8080/api')).toBe(
      'http://localhost:8080/api#top',
    )
    expect(resolveApiUrl('/api/user/login', 'http://localhost:8080')).toBe(
      'http://localhost:8080/api/user/login',
    )
    expect(resolveApiUrl('/course', '')).toBe('/api/course')
    expect(resolveApiUrl('/api/course', '')).toBe('/api/course')
    expect(resolveApiUrl('https://cdn.example.com/health', 'http://localhost:8080/api')).toBe(
      'https://cdn.example.com/health',
    )
  })

  it('resolveApiUrl and sendRequest read import.meta.env.VITE_API_BASE_URL when override is omitted', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080/api')
    expect(resolveApiUrl('/course')).toBe('http://localhost:8080/api/course')

    uniMock.request.mockImplementation((options) => {
      expect(options.url).toBe('http://localhost:8080/api/course')
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: [] },
      })
    })

    await expect(get<unknown[]>('/course')).resolves.toEqual([])
  })

  it('buildAuthHeaders injects trimmed Bearer token, deduplicates case-insensitively, and wires into requests', async () => {
    expect(buildAuthHeaders()).toEqual({
      'Content-Type': 'application/json',
    })
    expect(buildAuthHeaders({ 'content-type': 'text/plain', AUTHORIZATION: 'Custom abc' })).toEqual(
      {
        'content-type': 'text/plain',
        AUTHORIZATION: 'Custom abc',
      },
    )

    const authStore = useAuthStore()
    authStore.setLoginUser({ ...sampleUser, token: '  jwt-student-token  ' })

    expect(uniMock.storage.get(AUTH_TOKEN_KEY)).toBe(sampleUser.token)
    expect(getStoredToken()).toBe(sampleUser.token)
    expect(getStoredUser()?.username).toBe(sampleUser.username)

    expect(buildAuthHeaders({ 'X-Trace': 'abc' })).toEqual({
      'Content-Type': 'application/json',
      'X-Trace': 'abc',
      Authorization: `Bearer ${sampleUser.token}`,
    })

    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: { ok: true } },
      })
    })

    await post('/user/note', { title: 'Hi' }, { header: { 'X-Client': 'mp-weixin' } })
    expect(uniMock.request.mock.calls[0]?.[0].header).toEqual({
      'Content-Type': 'application/json',
      'X-Client': 'mp-weixin',
      Authorization: `Bearer ${sampleUser.token}`,
    })

    authStore.clearLoginUser()
    await get('/course')
    expect(uniMock.request.mock.calls[1]?.[0].header).toEqual({
      'Content-Type': 'application/json',
    })

    uniMock.storage.set(AUTH_TOKEN_KEY, '  padded-token  ')
    setActivePinia(undefined)
    expect(buildAuthHeaders()).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer padded-token',
    })
  })

  it('clears reactive token state and supports hydrate when notepia:token exists alone', () => {
    uniMock.storage.set(AUTH_TOKEN_KEY, 'orphan-token-xyz')
    setActivePinia(createPinia())
    const authStore = useAuthStore()

    expect(authStore.loginUser).toBeNull()
    expect(authStore.token).toBe('orphan-token-xyz')
    expect(authStore.isLoggedIn).toBe(true)

    authStore.clearLoginUser()
    expect(authStore.token).toBe('')
    expect(authStore.isLoggedIn).toBe(false)
    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)

    uniMock.storage.set(AUTH_USER_KEY, JSON.stringify(sampleUser))
    uniMock.storage.set(AUTH_TOKEN_KEY, sampleUser.token)
    expect(authStore.hydrate()).toEqual(sampleUser)
    expect(authStore.isLoggedIn).toBe(true)
    expect(authStore.token).toBe(sampleUser.token)
  })

  it('cleans corrupted JSON, schema-invalid notepia:user, and blank notepia:token safely', () => {
    uniMock.storage.set(AUTH_USER_KEY, '{broken-json')
    expect(getStoredUser()).toBeNull()
    expect(uniMock.storage.has(AUTH_USER_KEY)).toBe(false)

    uniMock.storage.set(AUTH_USER_KEY, JSON.stringify({ token: 'ok', userId: '42', role: 0 }))
    expect(getStoredUser()).toBeNull()
    expect(uniMock.storage.has(AUTH_USER_KEY)).toBe(false)

    uniMock.storage.set(AUTH_USER_KEY, JSON.stringify({ token: 'ok', userId: 42, role: 0 }))
    expect(getStoredUser()).toBeNull()
    expect(uniMock.storage.has(AUTH_USER_KEY)).toBe(false)

    uniMock.storage.set(AUTH_TOKEN_KEY, '   ')
    expect(getStoredToken()).toBeNull()
    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)
  })

  it('unwraps ApiResult data on code === 1, filters nullish params, and preserves existing query/hash', async () => {
    uniMock.request.mockImplementation((options) => {
      expect(options.method).toBe('GET')
      expect(options.url).toBe('/api/note?tab=all&page=1&q=C%2B%2B%20%E7%AC%94%E8%AE%B0#list')
      expect(options.timeout).toBe(5000)
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: { total: 1, rows: [{ id: 10 }] } },
      })
    })

    const data = await get<{ total: number; rows: Array<{ id: number }> }>('/note?tab=all#list', {
      params: { page: 1, q: 'C++ 笔记', keyword: undefined, empty: null },
      timeout: 5000,
    })

    expect(data).toEqual({ total: 1, rows: [{ id: 10 }] })
    expect(uniMock.showToast).not.toHaveBeenCalled()
  })

  it('supports post, put, and del with JSON body without leaking password into query', async () => {
    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: { id: 99 } },
      })
    })

    await expect(
      post<{ id: number }, { title: string }>('/user/note', { title: 'MD' }),
    ).resolves.toEqual({
      id: 99,
    })
    expect(uniMock.request.mock.calls[0]?.[0].method).toBe('POST')
    expect(uniMock.request.mock.calls[0]?.[0].data).toEqual({ title: 'MD' })

    await post('/user/note', undefined, { data: { keep: true } })
    expect(uniMock.request.mock.calls[1]?.[0].data).toEqual({ keep: true })

    await expect(
      put<{ id: number }, { title: string }>('/user/note/99', { title: 'New' }),
    ).resolves.toEqual({ id: 99 })
    expect(uniMock.request.mock.calls[2]?.[0].method).toBe('PUT')

    await expect(
      del<{ id: number }>('/user/account', { data: { password: 'secret-password' } }),
    ).resolves.toEqual({ id: 99 })
    const delOptions = uniMock.request.mock.calls[3]?.[0]
    expect(delOptions?.method).toBe('DELETE')
    expect(delOptions?.data).toEqual({ password: 'secret-password' })
    expect(delOptions?.url).toBe('/api/user/account')
    expect(delOptions?.url).not.toContain('secret-password')
  })

  it('rejects malformed 200 payloads and handles code !== 1 with silentError support', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: '<html>bad gateway</html>',
      })
    })
    await expect(get('/course')).rejects.toThrow('响应格式异常，请稍后重试')
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '响应格式异常，请稍后重试',
      icon: 'none',
    })

    uniMock.showToast.mockClear()

    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 0, message: '   ', data: null },
      })
    })
    await expect(post('/user/note', { title: 'blank' })).rejects.toThrow('请求失败')
    expect(uniMock.showToast).toHaveBeenCalledWith({ title: '请求失败', icon: 'none' })

    uniMock.showToast.mockClear()

    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 0, errorCode: 'BUSINESS_ERROR', message: '内容包含敏感词', data: null },
      })
    })

    await expect(post('/user/note', { title: 'bad' })).rejects.toThrow('内容包含敏感词')
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)
    expect(uniMock.showToast).toHaveBeenCalledWith({ title: '内容包含敏感词', icon: 'none' })

    uniMock.showToast.mockClear()

    await expect(post('/user/note', { title: 'bad' }, { silentError: true })).rejects.toThrow(
      '内容包含敏感词',
    )
    expect(uniMock.showToast).not.toHaveBeenCalled()
  })

  it('uses single-flight lock on concurrent HTTP 401 and avoids duplicate redirect on login page', async () => {
    vi.useFakeTimers()
    const authStore = useAuthStore()
    authStore.setLoginUser(sampleUser)

    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 401,
        data: { code: 0, message: 'Unauthorized', data: null },
      })
    })

    const results = await Promise.allSettled([
      get('/user/profile'),
      get('/user/stats'),
      post('/user/note', { title: 'a' }),
    ])

    expect(results.every((item) => item.status === 'rejected')).toBe(true)
    expect(authStore.loginUser).toBeNull()
    expect(authStore.isLoggedIn).toBe(false)
    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)
    expect(uniMock.storage.has(AUTH_USER_KEY)).toBe(false)
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '登录已过期，请重新登录',
      icon: 'none',
    })
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(1)
    expect(uniMock.navigateTo.mock.calls[0]?.[0].url).toBe(LOGIN_PAGE_URL)

    vi.runAllTimers()

    const originalGetCurrentPages = (globalThis as { getCurrentPages?: unknown }).getCurrentPages
    Object.defineProperty(globalThis, 'getCurrentPages', {
      value: () => [{ route: 'subpackages/auth/login' }],
      writable: true,
      configurable: true,
    })

    try {
      authStore.setLoginUser(sampleUser)
      await expect(get('/user/profile')).rejects.toThrow('登录已过期，请重新登录')
      expect(uniMock.navigateTo).toHaveBeenCalledTimes(1)

      // 位于任意认证分包子页面（如 register）时同样不重复压栈跳转
      Object.defineProperty(globalThis, 'getCurrentPages', {
        value: () => [{ route: 'subpackages/auth/register' }],
        writable: true,
        configurable: true,
      })
      authStore.setLoginUser(sampleUser)
      await expect(get('/user/profile')).rejects.toThrow('登录已过期，请重新登录')
      expect(uniMock.navigateTo).toHaveBeenCalledTimes(1)

      vi.runAllTimers()

      // 位于普通业务页时，401 携带当前页安全 redirect 跳转登录页
      Object.defineProperty(globalThis, 'getCurrentPages', {
        value: () => [{ route: 'subpackages/note/detail', options: { id: '42' } }],
        writable: true,
        configurable: true,
      })
      authStore.setLoginUser(sampleUser)
      await expect(get('/user/profile')).rejects.toThrow('登录已过期，请重新登录')
      expect(uniMock.navigateTo).toHaveBeenCalledTimes(2)
      expect(uniMock.navigateTo.mock.calls[1]?.[0].url).toBe(
        '/subpackages/auth/login?redirect=%2Fsubpackages%2Fnote%2Fdetail%3Fid%3D42',
      )
    } finally {
      Object.defineProperty(globalThis, 'getCurrentPages', {
        value: originalGetCurrentPages,
        writable: true,
        configurable: true,
      })
    }
  })

  it('falls back to reLaunch when navigateTo fails and releases 401 lock after fallback timeout', async () => {
    vi.useFakeTimers()
    const authStore = useAuthStore()
    authStore.setLoginUser(sampleUser)

    uniMock.navigateTo.mockImplementationOnce((options) => {
      const failRes = { errMsg: 'navigateTo:fail page stack limit' }
      options.fail?.(failRes)
      options.complete?.(failRes)
    })

    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 401,
        data: { code: 0, message: 'Unauthorized', data: null },
      })
    })

    await expect(get('/user/profile')).rejects.toThrow('登录已过期，请重新登录')
    expect(uniMock.reLaunch).toHaveBeenCalledTimes(1)
    expect(uniMock.reLaunch.mock.calls[0]?.[0].url).toBe(LOGIN_PAGE_URL)

    vi.runAllTimers()

    uniMock.navigateTo.mockImplementationOnce(() => {
      // 模拟导航既未触发 success 也未触发 fail
    })
    authStore.setLoginUser(sampleUser)
    await expect(get('/user/profile')).rejects.toThrow('登录已过期，请重新登录')

    vi.advanceTimersByTime(100)
    await expect(get('/user/stats')).rejects.toThrow('登录已过期，请重新登录')
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(2)

    vi.advanceTimersByTime(AUTH_REDIRECT_FALLBACK_MS)
    await expect(get('/user/profile')).rejects.toThrow('登录已过期，请重新登录')
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(3)

    vi.runAllTimers()

    // 非认证页触发 401 且 navigateTo 失败时，reLaunch 仍携带当前页安全 redirect
    const originalGetCurrentPages = (globalThis as { getCurrentPages?: unknown }).getCurrentPages
    Object.defineProperty(globalThis, 'getCurrentPages', {
      value: () => [{ route: 'subpackages/note/detail', options: { id: '88' } }],
      writable: true,
      configurable: true,
    })
    try {
      uniMock.navigateTo.mockImplementationOnce((options) => {
        const failRes = { errMsg: 'navigateTo:fail page stack limit' }
        options.fail?.(failRes)
        options.complete?.(failRes)
      })
      authStore.setLoginUser(sampleUser)
      await expect(get('/user/profile')).rejects.toThrow('登录已过期，请重新登录')
      expect(uniMock.reLaunch).toHaveBeenCalledTimes(2)
      expect(uniMock.reLaunch.mock.calls[1]?.[0].url).toBe(
        '/subpackages/auth/login?redirect=%2Fsubpackages%2Fnote%2Fdetail%3Fid%3D88',
      )
    } finally {
      Object.defineProperty(globalThis, 'getCurrentPages', {
        value: originalGetCurrentPages,
        writable: true,
        configurable: true,
      })
    }
  })

  it('handles HTTP 403 without clearing auth session or redirecting', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser(sampleUser)

    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 403,
        data: { code: 0, message: 'Forbidden', data: null },
      })
    })

    await expect(get('/user/profile')).rejects.toThrow('没有权限访问该资源')
    expect(authStore.isLoggedIn).toBe(true)
    expect(uniMock.storage.get(AUTH_TOKEN_KEY)).toBe(sampleUser.token)
    expect(uniMock.navigateTo).not.toHaveBeenCalled()
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '没有权限访问该资源',
      icon: 'none',
    })
    expect(handleAuthErrorStatus(200)).toBe(false)
  })

  it('handles HTTP 500, 502-504, and fail callbacks at client boundary with silentError support', async () => {
    expect(
      extractErrorMessage({
        code: 'ECONNABORTED',
        errMsg: 'request:fail timeout',
        statusCode: 504,
        data: { message: '   ' },
        response: { data: { message: '后端校验失败' } },
      }),
    ).toBe('后端校验失败')

    expect(extractErrorMessage({ errMsg: 'request:fail time out' })).toBe('请求超时，请稍后重试')
    expect(extractErrorMessage({ statusCode: 503, data: {} })).toBe('服务暂时不可用，请稍后重试')
    expect(extractErrorMessage(null)).toBe('请求失败，请稍后重试')

    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 500,
        data: { message: '服务异常（错误编号：1234abcd）' },
      })
    })
    await expect(get('/course')).rejects.toThrow('服务异常（错误编号：1234abcd）')
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '服务异常（错误编号：1234abcd）',
      icon: 'none',
    })

    uniMock.showToast.mockClear()
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({ statusCode: 502, data: {} })
    })
    await expect(get('/course')).rejects.toThrow('网关异常，请稍后重试')
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '网关异常，请稍后重试',
      icon: 'none',
    })

    uniMock.showToast.mockClear()
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({ statusCode: 504, data: {} })
    })
    await expect(get('/course', { silentError: true })).rejects.toThrow('网关超时，请稍后重试')
    expect(uniMock.showToast).not.toHaveBeenCalled()

    uniMock.request.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'request:fail time out' })
    })
    await expect(get('/course', { silentError: true })).rejects.toThrow('请求超时，请稍后重试')
    expect(uniMock.showToast).not.toHaveBeenCalled()
  })
})
