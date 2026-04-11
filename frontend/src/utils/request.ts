import axios from 'axios'
import type { AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import router from '@/router'
import type { ApiResult } from '@/types/apiResult'

const request = axios.create({
  baseURL: '/api',
  timeout: 5000,
})

request.interceptors.request.use(
  (config) => {
    const loginUserText = localStorage.getItem('loginUser')

    if (!loginUserText) {
      return config
    }

    try {
      const loginUser = JSON.parse(loginUserText) as { token?: string }

      if (loginUser.token) {
        config.headers.Authorization = `Bearer ${loginUser.token}`
      }
    } catch {
      localStorage.removeItem('loginUser')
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
      ElMessage.error('登录已过期，请重新登录')
      void router.push('/login')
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

export default request
