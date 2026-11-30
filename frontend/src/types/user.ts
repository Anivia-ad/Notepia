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

export type VerificationPurpose =
  | 'REGISTER'
  | 'PASSWORD_CHANGE'
  | 'PASSWORD_RESET'
  | 'EMAIL_CHANGE'

export interface LoginUser {
  token: string
  userId: number
  username: string
  email?: string | null
  role: number
  avatar?: string | null
  nickname?: string | null
}

export interface UserProfile {
  userId: number
  username: string
  email?: string | null
  avatar: string
  nickname?: string | null
  bio?: string | null
  role: number
}

export interface UpdateUserRequest {
  email?: string
  nickname?: string
  bio?: string
  oldPassword?: string
  newPassword?: string
  verificationCode?: string
}

export interface ChangeEmailRequest {
  newEmail: string
  verificationCode: string
}

export interface UserStats {
  totalNotes: number
  totalViews: number
  totalCollections: number
}
