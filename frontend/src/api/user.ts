import type { LoginUser, LoginRequest } from '@/types/user'
import { post } from '@/utils/request'

export const login = (data: LoginRequest) => {
  return post<LoginUser, LoginRequest>('/user/login', data)
}
