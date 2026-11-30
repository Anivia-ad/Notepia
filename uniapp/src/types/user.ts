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
  email?: string | null
  role: number
  avatar?: string | null
  nickname?: string | null
  bio?: string | null
  isNewUser?: boolean
}

export interface WeChatMiniappLoginDTO {
  code: string
}

export interface AvatarUploadVO {
  avatar: string
}

export interface UserProfile {
  userId: number
  username: string
  email?: string | null
  avatar?: string | null
  nickname?: string | null
  bio?: string | null
  role: number
}

export interface UserStats {
  totalNotes: number
  totalViews: number
  totalCollections?: number
}

export interface UpdateUserRequest {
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

export interface DeleteAccountRequest {
  password: string
}

export interface MyNoteCourseOption {
  courseId: number | null
  courseName: string
  count: number
}
