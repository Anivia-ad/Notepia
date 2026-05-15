import axios from 'axios'
import type { AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import router from '@/router'
import type { ApiResult } from '@/types/apiResult'
import { getAdminUser, getLoginUser, removeAdminUser, removeLoginUser } from '@/utils/auth'

const request = axios.create({
  baseURL: '/api',
  timeout: 5000,
})

request.interceptors.request.use(
  (config) => {
    const requestUrl = config.url || ''
    const loginUser = requestUrl.startsWith('/admin/') ? getAdminUser() : getLoginUser()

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
    if (error.response?.status === 401) {
      const currentPath = router.currentRoute.value.fullPath
      const isAdminRoute = currentPath.startsWith('/admin')

      if (isAdminRoute) {
        removeAdminUser()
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
    } else if (error.response?.status === 403) {
      ElMessage.error('没有权限访问该资源')
    } else {
      ElMessage.error(error.response?.data?.message || '请求失败')
    }

    return Promise.reject(error)
  },
)

export async function get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await request.get<ApiResult<T>>(url, config)
  const result = response.data

  if (result.code !== 1) {
    ElMessage.error(result.message || '请求失败')
    throw new Error(result.message || '请求失败')
  }

  return result.data
}

export async function post<T, D = unknown>(
  url: string,
  data?: D,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await request.post<ApiResult<T>>(url, data, config)
  const result = response.data

  if (result.code !== 1) {
    ElMessage.error(result.message || '请求失败')
    throw new Error(result.message || '请求失败')
  }

  return result.data
}

export async function put<T, D = unknown>(
  url: string,
  data?: D,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await request.put<ApiResult<T>>(url, data, config)
  const result = response.data

  if (result.code !== 1) {
    ElMessage.error(result.message || '请求失败')
    throw new Error(result.message || '请求失败')
  }

  return result.data
}

export async function del<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await request.delete<ApiResult<T>>(url, config)
  const result = response.data

  if (result.code !== 1) {
    ElMessage.error(result.message || '请求失败')
    throw new Error(result.message || '请求失败')
  }

  return result.data
}

export default request
