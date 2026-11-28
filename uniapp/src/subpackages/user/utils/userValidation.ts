import {
  PASSWORD_MAX_LENGTH,
  validateConfirmPassword,
  validateEmailAddress,
  validatePassword,
  validateVerificationCode,
} from '@/utils/validation'

export const NICKNAME_MAX_LENGTH = 50
export const BIO_MAX_LENGTH = 500

const FORBIDDEN_TECHNICAL_PATTERN =
  /(?:BUSINESS_ERROR|\b401\b|\b403\b|\b500\b|uCharts|Canvas|ArrayBuffer|\bNaN\b|deleteAccount|ECONNABORTED|Network Error|errMsg)/i

export interface ProfileFormSnapshot {
  nickname: string
  bio: string
}

export function getTrimmedLength(value: string): number {
  return typeof value === 'string' ? value.trim().length : 0
}

export function validateNickname(rawNickname: string): string | null {
  const trimmed = typeof rawNickname === 'string' ? rawNickname.trim() : ''
  if (trimmed.length > NICKNAME_MAX_LENGTH) {
    return `昵称长度不能超过 ${NICKNAME_MAX_LENGTH} 个字符`
  }
  return null
}

export function validateBio(rawBio: string): string | null {
  const trimmed = typeof rawBio === 'string' ? rawBio.trim() : ''
  if (trimmed.length > BIO_MAX_LENGTH) {
    return `个人简介长度不能超过 ${BIO_MAX_LENGTH} 个字符`
  }
  return null
}

export function isProfileFormDirty(
  current: ProfileFormSnapshot,
  initial: ProfileFormSnapshot,
): boolean {
  return (
    current.nickname.trim() !== initial.nickname.trim() || current.bio.trim() !== initial.bio.trim()
  )
}

export function validateOldPassword(rawPassword: string): string | null {
  if (!rawPassword || rawPassword.trim().length === 0) {
    return '请输入当前密码'
  }
  if (rawPassword.length > PASSWORD_MAX_LENGTH) {
    return `当前密码长度不能超过 ${PASSWORD_MAX_LENGTH} 个字符`
  }
  return null
}

export function validateNewPassword(rawPassword: string): string | null {
  return validatePassword(rawPassword, '请输入新密码')
}

export function validateConfirmNewPassword(
  newPassword: string,
  confirmPassword: string,
): string | null {
  return validateConfirmPassword(newPassword, confirmPassword, '请再次输入新密码')
}

export function validateSecurityVerificationCode(rawCode: string): string | null {
  return validateVerificationCode(rawCode)
}

export function validateNewEmailForChange(
  rawNewEmail: string,
  currentEmail?: string | null,
): string | null {
  const formatError = validateEmailAddress(rawNewEmail)
  if (formatError) {
    return formatError
  }

  const normalizedNew = rawNewEmail.trim().toLowerCase()
  const normalizedCurrent =
    typeof currentEmail === 'string' ? currentEmail.trim().toLowerCase() : ''
  if (normalizedCurrent.length > 0 && normalizedNew === normalizedCurrent) {
    return '新邮箱不能与当前绑定邮箱相同'
  }

  return null
}

export function validateDeleteAccountPassword(rawPassword: string): string | null {
  if (!rawPassword || rawPassword.trim().length === 0) {
    return '请输入当前密码以确认注销'
  }
  if (rawPassword.length > PASSWORD_MAX_LENGTH) {
    return `密码长度不能超过 ${PASSWORD_MAX_LENGTH} 个字符`
  }
  return null
}

export function sanitizeUserSettingsError(errorOrMessage: unknown, fallback: string): string {
  const raw = errorOrMessage instanceof Error ? errorOrMessage.message : errorOrMessage
  if (typeof raw !== 'string') {
    return fallback
  }
  const trimmed = raw.trim()
  if (!trimmed || FORBIDDEN_TECHNICAL_PATTERN.test(trimmed)) {
    return fallback
  }
  return trimmed
}
