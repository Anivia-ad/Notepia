import { post } from '@/utils/request'
import type { LoginRequest, LoginUser } from '@/types/user'

export const adminLogin = (data: LoginRequest) => post<LoginUser, LoginRequest>('/admin/login', data)
