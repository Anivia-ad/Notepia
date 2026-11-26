export interface LoginRequest {
  username: string
  password: string
}

export interface RegisterRequest {
  username: string
  email: string
  password: string
  verificationCode: string
}

export interface ResetPasswordRequest {
  email: string
  verificationCode: string
  newPassword: string
}

export type VerificationPurpose = 'REGISTER' | 'PASSWORD_CHANGE' | 'PASSWORD_RESET' | 'EMAIL_CHANGE'

export interface LoginUser {
  token: string
  userId: number
  username: string
  email: string
  role: number
  avatar?: string | null
  nickname?: string | null
}
