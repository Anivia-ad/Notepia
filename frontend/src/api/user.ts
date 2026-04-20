import type { LoginUser, LoginRequest, RegisterRequest, UserProfile, UserStats } from '@/types/user'
import { get, post } from '@/utils/request'

export const login = (data: LoginRequest) => {
  return post<LoginUser, LoginRequest>('/user/login', data)
}

export const register = (data: RegisterRequest) => {
  return post<LoginUser, RegisterRequest>('/user/register', data)
}

export const getUserProfile = () => {
  return get<UserProfile>('/user/profile')
}

export const getUserStats = () => {
  return get<UserStats>('/user/stats')
}
