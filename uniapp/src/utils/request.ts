import { getActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import type { ApiResult } from '@/types/apiResult'
import { clearAuthSession, getStoredToken } from '@/utils/auth'

export type QueryParamValue = string | number | boolean | undefined | null

export interface RequestConfig {
  silentError?: boolean
  timeout?: number
  header?: Record<string, string>
  params?: Record<string, QueryParamValue>
  data?: unknown
}

export const DEFAULT_TIMEOUT = 10000
export const AUTH_REDIRECT_FALLBACK_MS = 1500
export const LOGIN_PAGE_URL = '/subpackages/auth/login'

const STATUS_FALLBACK_MESSAGES: Record<number, string> = {
  502: '网关异常，请稍后重试',
  503: '服务暂时不可用，请稍后重试',
  504: '网关超时，请稍后重试',
}

let isHandlingUnauthorized = false
let lockEpoch = 0
let activeFallbackTimer: ReturnType<typeof setTimeout> | undefined
let activeReleaseTimer: ReturnType<typeof setTimeout> | undefined

function clearRedirectTimers(): void {
  if (activeFallbackTimer !== undefined) {
    clearTimeout(activeFallbackTimer)
    activeFallbackTimer = undefined
  }
  if (activeReleaseTimer !== undefined) {
    clearTimeout(activeReleaseTimer)
    activeReleaseTimer = undefined
  }
}

export function resetAuthRedirectLock(): void {
  lockEpoch += 1
  isHandlingUnauthorized = false
  clearRedirectTimers()
}

export function resolveApiUrl(path: string, baseUrlOverride?: string): string {
  const trimmedPath = path.trim()
  if (/^https?:\/\//i.test(trimmedPath)) {
    return trimmedPath
  }

  const rawBase = baseUrlOverride ?? import.meta.env.VITE_API_BASE_URL ?? ''
  const base = rawBase.trim().replace(/\/+$/, '')
  const normalizedPath = `/${trimmedPath.replace(/^\/+/, '')}`
  const hasApiPrefix = /^\/api(?:$|[/?#])/.test(normalizedPath)

  if (!base) {
    return hasApiPrefix ? normalizedPath : `/api${normalizedPath}`
  }

  if (base.endsWith('/api') && hasApiPrefix) {
    return `${base}${normalizedPath.slice(4)}`
  }

  return `${base}${normalizedPath}`
}

function hasHeaderKey(headers: Record<string, string>, targetKey: string): boolean {
  const lowerTarget = targetKey.toLowerCase()
  return Object.keys(headers).some((key) => key.toLowerCase() === lowerTarget)
}

export function buildAuthHeaders(extraHeaders?: Record<string, string>): Record<string, string> {
  const activePinia = getActivePinia()
  const authStore = activePinia ? useAuthStore(activePinia) : null
  const token = authStore ? authStore.token : (getStoredToken() ?? '')

  const headers: Record<string, string> = {
    ...(extraHeaders && hasHeaderKey(extraHeaders, 'content-type')
      ? {}
      : { 'Content-Type': 'application/json' }),
    ...extraHeaders,
  }

  const trimmedToken = token.trim()
  if (trimmedToken.length > 0 && !hasHeaderKey(headers, 'authorization')) {
    headers.Authorization = `Bearer ${trimmedToken}`
  }

  return headers
}

interface ErrorPayloadShape {
  message?: unknown
}

interface ErrorLikeShape {
  code?: unknown
  errMsg?: unknown
  message?: unknown
  statusCode?: unknown
  status?: unknown
  data?: unknown
  response?: {
    status?: unknown
    data?: unknown
  }
}

function parseErrorData(raw: unknown): ErrorPayloadShape | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed.startsWith('{')) {
      return null
    }
    try {
      const parsed: unknown = JSON.parse(trimmed)
      return typeof parsed === 'object' && parsed !== null ? (parsed as ErrorPayloadShape) : null
    } catch {
      return null
    }
  }

  if (typeof raw === 'object' && raw !== null) {
    return raw as ErrorPayloadShape
  }

  return null
}

/**
 * 按优先级提取中文错误文案：
 * 1. 后端响应体 data.message
 * 2. 超时（ECONNABORTED / timeout / timed out / time out / 超时）
 * 3. 网络异常（request:fail / Network Error / network）
 * 4. HTTP 502/503/504 兜底（不覆盖 500 后端文案）
 * 5. 默认兜底文案
 */
export function extractErrorMessage(error: unknown): string {
  if (typeof error !== 'object' || error === null) {
    return '请求失败，请稍后重试'
  }

  const err = error as ErrorLikeShape
  const directData = parseErrorData(err.data)
  const responseData = parseErrorData(err.response?.data)
  const backendMessage = [directData?.message, responseData?.message].find(
    (msg): msg is string => typeof msg === 'string' && msg.trim().length > 0,
  )

  if (backendMessage) {
    return backendMessage
  }

  const rawText = [err.code, err.errMsg, err.message]
    .filter((item): item is string => typeof item === 'string')
    .join(' ')
  const lowerText = rawText.toLowerCase()

  if (
    err.code === 'ECONNABORTED' ||
    lowerText.includes('timeout') ||
    lowerText.includes('timed out') ||
    lowerText.includes('time out') ||
    rawText.includes('超时')
  ) {
    return '请求超时，请稍后重试'
  }

  if (
    lowerText.includes('request:fail') ||
    lowerText.includes('network error') ||
    lowerText.includes('network')
  ) {
    return '网络异常，请检查连接后重试'
  }

  const statusCandidate = err.statusCode ?? err.status ?? err.response?.status
  if (typeof statusCandidate === 'number' && STATUS_FALLBACK_MESSAGES[statusCandidate]) {
    return STATUS_FALLBACK_MESSAGES[statusCandidate]
  }

  return '请求失败，请稍后重试'
}

function isAlreadyOnLoginPage(): boolean {
  if (typeof getCurrentPages !== 'function') {
    return false
  }
  try {
    const pages = getCurrentPages()
    const topPage = pages[pages.length - 1]
    const route = typeof topPage?.route === 'string' ? topPage.route.replace(/^\/+/, '') : ''
    return route === LOGIN_PAGE_URL.slice(1)
  } catch {
    return false
  }
}

export function handleAuthErrorStatus(status: number): boolean {
  if (status === 401) {
    if (isHandlingUnauthorized) {
      return true
    }
    isHandlingUnauthorized = true
    const currentEpoch = lockEpoch
    let lockReleased = false

    const releaseLock = () => {
      if (lockReleased || currentEpoch !== lockEpoch) {
        return
      }
      lockReleased = true
      if (activeFallbackTimer !== undefined) {
        clearTimeout(activeFallbackTimer)
        activeFallbackTimer = undefined
      }
      activeReleaseTimer = setTimeout(() => {
        activeReleaseTimer = undefined
        if (currentEpoch === lockEpoch) {
          isHandlingUnauthorized = false
        }
      }, 0)
    }

    activeFallbackTimer = setTimeout(releaseLock, AUTH_REDIRECT_FALLBACK_MS)

    try {
      const activePinia = getActivePinia()
      if (activePinia) {
        useAuthStore(activePinia).clearLoginUser()
      } else {
        clearAuthSession()
      }

      uni.showToast({
        title: '登录已过期，请重新登录',
        icon: 'none',
      })

      if (isAlreadyOnLoginPage()) {
        releaseLock()
        return true
      }

      uni.navigateTo({
        url: LOGIN_PAGE_URL,
        success: releaseLock,
        fail: () => {
          try {
            uni.reLaunch({
              url: LOGIN_PAGE_URL,
              complete: releaseLock,
            })
          } catch {
            releaseLock()
          }
        },
      })
    } catch {
      releaseLock()
    }

    return true
  }

  if (status === 403) {
    uni.showToast({
      title: '没有权限访问该资源',
      icon: 'none',
    })
    return true
  }

  return false
}

function appendQueryParams(url: string, params?: Record<string, QueryParamValue>): string {
  if (!params) {
    return url
  }

  const pairs: string[] = []
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      continue
    }
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }

  if (pairs.length === 0) {
    return url
  }

  const hashIndex = url.indexOf('#')
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : ''
  const separator = base.includes('?') ? (/[?&]$/.test(base) ? '' : '&') : '?'
  return `${base}${separator}${pairs.join('&')}${hash}`
}

function parseApiResult<T>(raw: unknown): ApiResult<T> | null {
  let payload: unknown = raw
  if (typeof raw === 'string') {
    try {
      payload = JSON.parse(raw)
    } catch {
      return null
    }
  }

  if (typeof payload !== 'object' || payload === null) {
    return null
  }

  const candidate = payload as Partial<ApiResult<T>>
  if (typeof candidate.code !== 'number') {
    return null
  }

  return {
    code: candidate.code,
    errorCode: candidate.errorCode,
    message: typeof candidate.message === 'string' ? candidate.message : '',
    data: candidate.data as T,
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

function showToastIfAllowed(message: string, silentError?: boolean): void {
  if (!silentError) {
    uni.showToast({
      title: message,
      icon: 'none',
    })
  }
}

function sendRequest<T>(method: HttpMethod, url: string, config?: RequestConfig): Promise<T> {
  const fullUrl = appendQueryParams(resolveApiUrl(url), config?.params)
  const headers = buildAuthHeaders(config?.header)

  return new Promise<T>((resolve, reject) => {
    uni.request({
      url: fullUrl,
      method,
      data: config?.data as string | AnyObject | ArrayBuffer | undefined,
      header: headers,
      timeout: config?.timeout ?? DEFAULT_TIMEOUT,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const result = parseApiResult<T>(res.data)
          if (!result) {
            const msg = '响应格式异常，请稍后重试'
            showToastIfAllowed(msg, config?.silentError)
            reject(new Error(msg))
            return
          }

          if (result.code !== 1) {
            const msg = result.message.trim() || '请求失败'
            showToastIfAllowed(msg, config?.silentError)
            reject(new Error(msg))
            return
          }

          resolve(result.data)
          return
        }

        const handled = handleAuthErrorStatus(res.statusCode)
        const msg =
          res.statusCode === 401
            ? '登录已过期，请重新登录'
            : res.statusCode === 403
              ? '没有权限访问该资源'
              : extractErrorMessage(res)

        if (!handled) {
          showToastIfAllowed(msg, config?.silentError)
        }
        reject(new Error(msg))
      },
      fail: (err) => {
        const msg = extractErrorMessage(err)
        showToastIfAllowed(msg, config?.silentError)
        reject(new Error(msg))
      },
    })
  })
}

export function get<T>(url: string, config?: RequestConfig): Promise<T> {
  return sendRequest<T>('GET', url, config)
}

export function post<T, D = unknown>(url: string, data?: D, config?: RequestConfig): Promise<T> {
  return sendRequest<T>('POST', url, data !== undefined ? { ...config, data } : config)
}

export function put<T, D = unknown>(url: string, data?: D, config?: RequestConfig): Promise<T> {
  return sendRequest<T>('PUT', url, data !== undefined ? { ...config, data } : config)
}

export function del<T>(url: string, config?: RequestConfig): Promise<T> {
  return sendRequest<T>('DELETE', url, config)
}
