export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const EMAIL_MAX_LENGTH = 191
export const VERIFICATION_CODE_PATTERN = /^\d{6}$/
export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 50
export const PASSWORD_MIN_LENGTH = 6
export const PASSWORD_MAX_LENGTH = 50

/**
 * 校验登录账号（非空且不超过 50 个字符）。
 */
export function validateLoginUsername(rawUsername: string): string | null {
  const username = rawUsername.trim()

  if (!username) {
    return '请输入账号'
  }

  if (username.length > USERNAME_MAX_LENGTH) {
    return `账号长度不能超过${USERNAME_MAX_LENGTH}个字符`
  }

  return null
}

/**
 * 校验登录密码（不 trim 密码，非空且长度不超过 50 个字符）。
 */
export function validateLoginPassword(rawPassword: string): string | null {
  if (!rawPassword || rawPassword.trim().length === 0) {
    return '请输入密码'
  }

  if (rawPassword.length > PASSWORD_MAX_LENGTH) {
    return `密码长度不能超过${PASSWORD_MAX_LENGTH}个字符`
  }

  return null
}

/**
 * 校验注册用户名（3-50 个字符）。
 */
export function validateRegisterUsername(rawUsername: string): string | null {
  const username = rawUsername.trim()

  if (!username) {
    return '请输入账号'
  }

  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    return `账号长度应为${USERNAME_MIN_LENGTH}到${USERNAME_MAX_LENGTH}个字符`
  }

  return null
}

/**
 * 校验邮箱地址格式与长度，校验通过返回 null，否则返回错误提示文案。
 */
export function validateEmailAddress(rawEmail: string): string | null {
  const email = rawEmail.trim()

  if (!email) {
    return '请输入邮箱'
  }

  if (email.length > EMAIL_MAX_LENGTH) {
    return `邮箱长度不能超过${EMAIL_MAX_LENGTH}个字符`
  }

  if (!EMAIL_PATTERN.test(email)) {
    return '邮箱格式不正确'
  }

  return null
}

/**
 * 校验注册或重置密码（不 trim 密码，长度为 6-50 个字符）。
 */
export function validatePassword(rawPassword: string, emptyMessage = '请输入密码'): string | null {
  if (!rawPassword || rawPassword.trim().length === 0) {
    return emptyMessage
  }

  if (rawPassword.length < PASSWORD_MIN_LENGTH || rawPassword.length > PASSWORD_MAX_LENGTH) {
    return `密码长度应为${PASSWORD_MIN_LENGTH}到${PASSWORD_MAX_LENGTH}个字符`
  }

  return null
}

/**
 * 校验确认密码（不 trim 密码，需与原密码完全一致）。
 */
export function validateConfirmPassword(
  password: string,
  confirmPassword: string,
  emptyMessage = '请再次输入密码',
): string | null {
  if (!confirmPassword) {
    return emptyMessage
  }

  if (confirmPassword !== password) {
    return '两次输入的密码不一致'
  }

  return null
}

/**
 * 校验 6 位数字验证码格式，校验通过返回 null，否则返回错误提示文案。
 */
export function validateVerificationCode(rawCode: string): string | null {
  const code = rawCode.trim()

  if (!code) {
    return '请输入验证码'
  }

  if (!VERIFICATION_CODE_PATTERN.test(code)) {
    return '验证码必须为6位数字'
  }

  return null
}
