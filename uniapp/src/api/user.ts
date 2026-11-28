import type { NoteListItem } from '@/types/note'
import type {
  LoginRequest,
  LoginUser,
  RegisterRequest,
  ResetPasswordRequest,
  UserProfile,
  UserStats,
  VerificationPurpose,
} from '@/types/user'
import { get, post, put, type RequestConfig } from '@/utils/request'

export const VERIFICATION_CODE_TIMEOUT = 15000

export interface GetUserNotesParams {
  courseId?: number
}

export function login(data: LoginRequest, config?: RequestConfig): Promise<LoginUser> {
  return post<LoginUser, LoginRequest>('/user/login', data, config)
}

export function register(data: RegisterRequest, config?: RequestConfig): Promise<LoginUser> {
  return post<LoginUser, RegisterRequest>('/user/register', data, config)
}

export function resetPassword(data: ResetPasswordRequest, config?: RequestConfig): Promise<void> {
  return put<void, ResetPasswordRequest>('/user/reset-password', data, config)
}

export function sendVerificationCode(
  purpose: VerificationPurpose,
  email?: string,
  config?: RequestConfig,
): Promise<void> {
  const url =
    purpose === 'PASSWORD_CHANGE' || purpose === 'EMAIL_CHANGE'
      ? '/user/verification/send-code'
      : '/verification/send-code'

  const trimmedEmail = typeof email === 'string' ? email.trim() : ''
  const payload =
    purpose !== 'PASSWORD_CHANGE' && trimmedEmail.length > 0
      ? { purpose, email: trimmedEmail }
      : { purpose }

  return post<void>(url, payload, {
    ...config,
    timeout: config?.timeout ?? VERIFICATION_CODE_TIMEOUT,
  })
}

export function getUserProfile(config?: RequestConfig): Promise<UserProfile> {
  return get<UserProfile>('/user/profile', config)
}

export function getUserStats(config?: RequestConfig): Promise<UserStats> {
  return get<UserStats>('/user/stats', config)
}

export function getUserNotes(
  params?: GetUserNotesParams,
  config?: RequestConfig,
): Promise<NoteListItem[]> {
  const courseId = params?.courseId
  const query =
    typeof courseId === 'number' && Number.isSafeInteger(courseId) && courseId > 0
      ? { courseId }
      : undefined

  return get<NoteListItem[]>('/user/notes', {
    ...config,
    params: query ? { ...config?.params, ...query } : config?.params,
  })
}
