import type { FormItemRule } from 'element-plus'

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const EMAIL_MAX_LENGTH = 191
export const VERIFICATION_CODE_PATTERN = /^\d{6}$/

export type FormFieldValidator = (
  _rule: unknown,
  value: string,
  callback: (error?: Error) => void,
) => void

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

/**
 * Element Plus 邮箱表单校验器。
 */
export const emailValidator: FormFieldValidator = (_rule, value, callback) => {
  const errorMessage = validateEmailAddress(value ?? '')
  if (errorMessage) {
    callback(new Error(errorMessage))
    return
  }

  callback()
}

/**
 * Element Plus 验证码表单校验器。
 */
export const verificationCodeValidator: FormFieldValidator = (_rule, value, callback) => {
  const errorMessage = validateVerificationCode(value ?? '')
  if (errorMessage) {
    callback(new Error(errorMessage))
    return
  }

  callback()
}

/**
 * 生成标准 6 位邮箱验证码的 Element Plus 表单校验规则。
 */
export function createVerificationCodeRules(): FormItemRule[] {
  return [
    { required: true, message: '请输入验证码', trigger: 'blur' },
    { validator: verificationCodeValidator, trigger: 'blur' },
  ]
}
