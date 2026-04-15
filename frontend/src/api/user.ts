import type { LoginUser, LoginRequest, RegisterRequest } from '@/types/user'
import { post } from '@/utils/request'

export const login = (data: LoginRequest) => {
  return post<LoginUser, LoginRequest>('/user/login', data)
}

export const register = (data: RegisterRequest) => {
  return post<LoginUser, RegisterRequest>('/user/register', data)
}
