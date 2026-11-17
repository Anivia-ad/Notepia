import { describe, expect, it, vi } from 'vitest'
import {
  EMAIL_MAX_LENGTH,
  createVerificationCodeRules,
  emailValidator,
  validateEmailAddress,
  validateVerificationCode,
  verificationCodeValidator,
} from '../validation'

describe('validateEmailAddress', () => {
  it('returns required error for empty or whitespace-only input', () => {
    expect(validateEmailAddress('')).toBe('请输入邮箱')
    expect(validateEmailAddress('   ')).toBe('请输入邮箱')
  })

  it('returns length error when trimmed email exceeds 191 characters', () => {
    const suffix = '@example.com'
    const exactLimit = `${'a'.repeat(EMAIL_MAX_LENGTH - suffix.length)}${suffix}`
    const overLimit = `${'a'.repeat(EMAIL_MAX_LENGTH - suffix.length + 1)}${suffix}`

    expect(exactLimit).toHaveLength(EMAIL_MAX_LENGTH)
    expect(validateEmailAddress(exactLimit)).toBeNull()
    expect(validateEmailAddress(overLimit)).toBe('邮箱长度不能超过191个字符')
  })

  it('returns format error for invalid email addresses', () => {
    expect(validateEmailAddress('invalid')).toBe('邮箱格式不正确')
    expect(validateEmailAddress('user@')).toBe('邮箱格式不正确')
    expect(validateEmailAddress('@example.com')).toBe('邮箱格式不正确')
    expect(validateEmailAddress('user@example')).toBe('邮箱格式不正确')
    expect(validateEmailAddress('user name@example.com')).toBe('邮箱格式不正确')
  })

  it('returns null for valid email addresses including surrounding spaces', () => {
    expect(validateEmailAddress('alice@example.com')).toBeNull()
    expect(validateEmailAddress('  alice@campus.edu.cn  ')).toBeNull()
  })
})

describe('validateVerificationCode', () => {
  it('returns required error for empty or whitespace-only input', () => {
    expect(validateVerificationCode('')).toBe('请输入验证码')
    expect(validateVerificationCode('   ')).toBe('请输入验证码')
  })

  it('returns format error when code is not 6 digits', () => {
    expect(validateVerificationCode('12345')).toBe('验证码必须为6位数字')
    expect(validateVerificationCode('1234567')).toBe('验证码必须为6位数字')
    expect(validateVerificationCode('12345a')).toBe('验证码必须为6位数字')
    expect(validateVerificationCode('12 345')).toBe('验证码必须为6位数字')
  })

  it('returns null for a 6-digit code', () => {
    expect(validateVerificationCode('012345')).toBeNull()
    expect(validateVerificationCode('  654321  ')).toBeNull()
  })
})

describe('Element Plus validator adapters', () => {
  it('invokes callback with Error on invalid values and without arguments on valid values', () => {
    const emailCb = vi.fn()
    emailValidator({}, 'bad-email', emailCb)
    expect(emailCb).toHaveBeenCalledWith(expect.any(Error))
    expect((emailCb.mock.calls[0]?.[0] as Error | undefined)?.message).toBe('邮箱格式不正确')

    emailCb.mockClear()
    emailValidator({}, 'alice@example.com', emailCb)
    expect(emailCb).toHaveBeenCalledWith()

    const codeCb = vi.fn()
    verificationCodeValidator({}, '123', codeCb)
    expect(codeCb).toHaveBeenCalledWith(expect.any(Error))
    expect((codeCb.mock.calls[0]?.[0] as Error | undefined)?.message).toBe('验证码必须为6位数字')

    codeCb.mockClear()
    verificationCodeValidator({}, '123456', codeCb)
    expect(codeCb).toHaveBeenCalledWith()
  })

  it('creates standard verification code rules', () => {
    const rules = createVerificationCodeRules()
    expect(rules).toHaveLength(2)
    expect(rules[0]).toMatchObject({ required: true, trigger: 'blur' })
    expect(rules[1]).toMatchObject({ validator: verificationCodeValidator, trigger: 'blur' })
  })
})
