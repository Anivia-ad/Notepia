import type { LoginUser, LoginRequest, RegisterRequest, UserProfile, UserStats, UpdateUserRequest } from '@/types/user'
import type { NoteListItem } from '@/types/note'
import { get, post, put, del } from '@/utils/request'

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

export const getUserNotes = () => {
  return get<NoteListItem[]>('/user/notes')
}

export const updateUserProfile = (data: UpdateUserRequest) => {
  return put<void, UpdateUserRequest>('/user/profile', data)
}

export const sendVerificationCode = (email: string) => {
  return post<void>('/verification/send-code', { email })
}

export const verifyCode = (email: string, code: string) => {
  return post<void>('/verification/verify-code', { email, code })
}

export const deleteAccount = (password: string) => {
  return del<void>('/user/account', { params: { password } })
}
