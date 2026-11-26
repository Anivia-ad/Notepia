import type {
  LoginRequest,
  LoginUser,
  RegisterRequest,
  ResetPasswordRequest,
  VerificationPurpose,
} from '@/types/user'
import { post, put, type RequestConfig } from '@/utils/request'

export const VERIFICATION_CODE_TIMEOUT = 15000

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
