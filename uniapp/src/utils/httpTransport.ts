import { getActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { clearAuthSession, getStoredToken } from '@/utils/auth'
import {
  LOGIN_PAGE_URL,
  buildAuthPageUrl,
  getCurrentPageRedirectPath,
  isAuthSubpackageRoute,
} from '@/utils/authRedirect'

export const AUTH_REDIRECT_FALLBACK_MS = 1500
export { LOGIN_PAGE_URL }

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

function findBackendErrorMessage(err: ErrorLikeShape): string | undefined {
  const directData = parseErrorData(err.data)
  const responseData = parseErrorData(err.response?.data)
  return [directData?.message, responseData?.message].find(
    (msg): msg is string => typeof msg === 'string' && msg.trim().length > 0,
  )
}

function isTimeoutError(err: ErrorLikeShape, rawText: string, lowerText: string): boolean {
  return (
    err.code === 'ECONNABORTED' ||
    lowerText.includes('timeout') ||
    lowerText.includes('timed out') ||
    lowerText.includes('time out') ||
    rawText.includes('超时')
  )
}

function isNetworkError(lowerText: string): boolean {
  return (
    lowerText.includes('request:fail') ||
    lowerText.includes('network error') ||
    lowerText.includes('network')
  )
}

function readStatusFallbackMessage(err: ErrorLikeShape): string | null {
  const statusCandidate = err.statusCode ?? err.status ?? err.response?.status
  if (typeof statusCandidate === 'number' && STATUS_FALLBACK_MESSAGES[statusCandidate]) {
    return STATUS_FALLBACK_MESSAGES[statusCandidate]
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
  const backendMessage = findBackendErrorMessage(err)
  if (backendMessage) {
    return backendMessage
  }

  const rawText = [err.code, err.errMsg, err.message]
    .filter((item): item is string => typeof item === 'string')
    .join(' ')
  const lowerText = rawText.toLowerCase()

  if (isTimeoutError(err, rawText, lowerText)) {
    return '请求超时，请稍后重试'
  }
  if (isNetworkError(lowerText)) {
    return '网络异常，请检查连接后重试'
  }

  return readStatusFallbackMessage(err) ?? '请求失败，请稍后重试'
}

function isAlreadyInAuthSubpackage(): boolean {
  if (typeof getCurrentPages !== 'function') {
    return false
  }
  try {
    const pages = getCurrentPages()
    const topPage = pages[pages.length - 1]
    const route = typeof topPage?.route === 'string' ? topPage.route : ''
    return isAuthSubpackageRoute(route)
  } catch {
    return false
  }
}

function createUnauthorizedLockReleaser(currentEpoch: number): () => void {
  let lockReleased = false
  return () => {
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
}

function clearSessionOnUnauthorized(): void {
  const activePinia = getActivePinia()
  if (activePinia) {
    useAuthStore(activePinia).clearLoginUser()
    return
  }
  clearAuthSession()
}

function navigateToLoginForUnauthorized(releaseLock: () => void): void {
  const currentRedirect = getCurrentPageRedirectPath()
  const targetUrl = currentRedirect
    ? buildAuthPageUrl(LOGIN_PAGE_URL, currentRedirect)
    : LOGIN_PAGE_URL

  uni.navigateTo({
    url: targetUrl,
    success: releaseLock,
    fail: () => {
      try {
        uni.reLaunch({
          url: targetUrl,
          complete: releaseLock,
        })
      } catch {
        releaseLock()
      }
    },
  })
}

function handleUnauthorizedStatus(): void {
  if (isHandlingUnauthorized) {
    return
  }
  isHandlingUnauthorized = true
  const releaseLock = createUnauthorizedLockReleaser(lockEpoch)
  activeFallbackTimer = setTimeout(releaseLock, AUTH_REDIRECT_FALLBACK_MS)

  try {
    clearSessionOnUnauthorized()
    uni.showToast({
      title: '登录已过期，请重新登录',
      icon: 'none',
    })

    if (isAlreadyInAuthSubpackage()) {
      releaseLock()
      return
    }
    navigateToLoginForUnauthorized(releaseLock)
  } catch {
    releaseLock()
  }
}

export function handleAuthErrorStatus(status: number): boolean {
  if (status === 401) {
    handleUnauthorizedStatus()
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
