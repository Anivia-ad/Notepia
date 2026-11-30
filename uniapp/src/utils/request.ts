import type { ApiResult } from '@/types/apiResult'
import {
  AUTH_REDIRECT_FALLBACK_MS,
  LOGIN_PAGE_URL,
  buildAuthHeaders,
  extractErrorMessage,
  handleAuthErrorStatus,
  resetAuthRedirectLock,
  resolveApiUrl,
} from './httpTransport'

export {
  AUTH_REDIRECT_FALLBACK_MS,
  LOGIN_PAGE_URL,
  buildAuthHeaders,
  extractErrorMessage,
  handleAuthErrorStatus,
  resetAuthRedirectLock,
  resolveApiUrl,
}

export type QueryParamValue = string | number | boolean | undefined | null

export interface RequestConfig {
  silentError?: boolean
  timeout?: number
  header?: Record<string, string>
  params?: Record<string, QueryParamValue>
  data?: unknown
}

export const DEFAULT_TIMEOUT = 10000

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

function handleRequestNonOkStatus(
  res: UniApp.RequestSuccessCallbackResult,
  config: RequestConfig | undefined,
  reject: (reason: Error) => void,
): void {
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
}

function handleRequestSuccess<T>(
  res: UniApp.RequestSuccessCallbackResult,
  config: RequestConfig | undefined,
  resolve: (value: T) => void,
  reject: (reason: Error) => void,
): void {
  if (res.statusCode < 200 || res.statusCode >= 300) {
    handleRequestNonOkStatus(res, config, reject)
    return
  }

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
      success: (res) => handleRequestSuccess<T>(res, config, resolve, reject),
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
