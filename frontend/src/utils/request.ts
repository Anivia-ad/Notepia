import axios from 'axios'
import type { AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import { getActivePinia } from 'pinia'
import router from '@/router'
import { useAuthStore } from '@/stores/auth'
import type { ApiResult } from '@/types/apiResult'
import { getAdminUser, getLoginUser, removeAdminUser, removeLoginUser } from '@/utils/auth'

const request = axios.create({
  baseURL: '/api',
  timeout: 5000,
})

export interface RequestConfig extends AxiosRequestConfig {
  silentError?: boolean
}

function shouldShowError(config?: RequestConfig) {
  return !config?.silentError
}

const STATUS_FALLBACK_MESSAGES: Record<number, string> = {
  502: '网关异常，请稍后重试',
  503: '服务暂时不可用，请稍后重试',
  504: '网关超时，请稍后重试',
}

interface AxiosLikeError {
  code?: string
  message?: string
  response?: {
    status?: number
    data?: { message?: unknown }
  }
}

/**
 * 从 axios 错误中按以下优先级提取展示文案：
 * 1. response.data.message
 * 2. ECONNABORTED → 超时
 * 3. message 含 Network Error → 网络异常
 * 4. response.status 命中 502/503/504 → 对应中文（不覆盖 500，让后端 message 直出）
 * 5. 兜底 → 请求失败，请稍后重试
 */
export function extractErrorMessage(error: unknown): string {
  if (typeof error !== 'object' || error === null) {
    return '请求失败，请稍后重试'
  }

  const err = error as AxiosLikeError

  const backendMessage = err.response?.data?.message
  if (typeof backendMessage === 'string' && backendMessage.length > 0) {
    return backendMessage
  }

  if (err.code === 'ECONNABORTED') {
    return '请求超时，请稍后重试'
  }

  if (typeof err.message === 'string' && err.message.includes('Network Error')) {
    return '网络异常，请检查连接后重试'
  }

  const status = err.response?.status
  if (typeof status === 'number' && STATUS_FALLBACK_MESSAGES[status]) {
    return STATUS_FALLBACK_MESSAGES[status]
  }

  return '请求失败，请稍后重试'
}

export function handleAuthErrorStatus(status: number) {
  if (status === 401) {
    const currentPath = router.currentRoute.value.fullPath
    const isAdminRoute = currentPath.startsWith('/admin')

    const activePinia = getActivePinia()
    const authStore = activePinia ? useAuthStore(activePinia) : null

    if (isAdminRoute) {
      if (authStore) {
        authStore.clearAdminUser()
      } else {
        removeAdminUser()
      }
    } else if (authStore) {
      authStore.clearLoginUser()
    } else {
      removeLoginUser()
    }

    ElMessage.error(isAdminRoute ? '后台登录已过期，请重新登录' : '登录已过期，请重新登录')
    void router.push({
      path: isAdminRoute ? '/admin/login' : '/login',
      query: {
        redirect: currentPath,
      },
    })
    return true
  }

  if (status === 403) {
    ElMessage.error('没有权限访问该资源')
    return true
  }

  return false
}

request.interceptors.request.use(
  (config) => {
    const requestUrl = config.url || ''
    const activePinia = getActivePinia()
    const authStore = activePinia ? useAuthStore(activePinia) : null
    const loginUser = requestUrl.startsWith('/admin/')
      ? (authStore ? authStore.adminUser : getAdminUser())
      : (authStore ? authStore.loginUser : getLoginUser())

    if (loginUser?.token) {
      config.headers.Authorization = `Bearer ${loginUser.token}`
    }

    return config
  },
  (error) => {
    return Promise.reject(error)
  },
)

request.interceptors.response.use(
  (response) => {
    return response
  },
  (error) => {
    const config = error.config as RequestConfig | undefined
    const status = error.response?.status

    if (!status || !handleAuthErrorStatus(status)) {
      if (shouldShowError(config)) {
        ElMessage.error(extractErrorMessage(error))
      }
    }

    return Promise.reject(error)
  },
)

export async function get<T>(url: string, config?: RequestConfig): Promise<T> {
  const response = await request.get<ApiResult<T>>(url, config)
  const result = response.data

  if (result.code !== 1) {
    if (shouldShowError(config)) {
      ElMessage.error(result.message || '请求失败')
    } 
    throw new Error(result.message || '请求失败')
  }

  return result.data
}

export async function post<T, D = unknown>(
  url: string,
  data?: D,
  config?: RequestConfig,
): Promise<T> {
  const response = await request.post<ApiResult<T>>(url, data, config)
  const result = response.data

  if (result.code !== 1) {
    if (shouldShowError(config)) {
      ElMessage.error(result.message || '请求失败')
    }
    throw new Error(result.message || '请求失败')
  }

  return result.data
}

export async function put<T, D = unknown>(
  url: string,
  data?: D,
  config?: RequestConfig,
): Promise<T> {
  const response = await request.put<ApiResult<T>>(url, data, config)
  const result = response.data

  if (result.code !== 1) {
    if (shouldShowError(config)) {
      ElMessage.error(result.message || '请求失败')
    }
    throw new Error(result.message || '请求失败')
  }

  return result.data
}

export async function del<T>(url: string, config?: RequestConfig): Promise<T> {
  const response = await request.delete<ApiResult<T>>(url, config)
  const result = response.data

  if (result.code !== 1) {
    if (shouldShowError(config)) {
      ElMessage.error(result.message || '请求失败')
    }
    throw new Error(result.message || '请求失败')
  }

  return result.data
}

export default request
