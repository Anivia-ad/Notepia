import type {
  ChangeEmailRequest,
  LoginUser,
  LoginRequest,
  RegisterRequest,
  UserProfile,
  UserStats,
  UpdateUserRequest,
  VerificationPurpose,
} from '@/types/user'
import type { NoteListItem } from '@/types/note'
import { useAuthStore } from '@/stores/auth'
import { get, post, put, del } from '@/utils/request'

export interface GetUserNotesParams {
  courseId?: number
}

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

export const getUserNotes = (params?: GetUserNotesParams) => {
  return get<NoteListItem[]>('/user/notes', {
    params,
  })
}

export const updateUserProfile = async (data: UpdateUserRequest) => {
  await put<void, UpdateUserRequest>('/user/profile', data)
  if (data.nickname !== undefined) {
    const authStore = useAuthStore()
    if (authStore.loginUser) {
      authStore.setLoginUser({
        ...authStore.loginUser,
        nickname: data.nickname.trim() || null,
      })
    }
  }
}

export const changeUserEmail = (data: ChangeEmailRequest) => {
  return put<void, ChangeEmailRequest>('/user/email', data)
}

export const sendVerificationCode = (purpose: VerificationPurpose, email?: string) => {
  const url =
    purpose === 'PASSWORD_CHANGE' || purpose === 'EMAIL_CHANGE'
      ? '/user/verification/send-code'
      : '/verification/send-code'

  return post<void>(url, { purpose, email }, { timeout: 15000 })
}

export const deleteAccount = (password: string) => {
  return del<void>('/user/account', {
    data: { password },
  })
}
