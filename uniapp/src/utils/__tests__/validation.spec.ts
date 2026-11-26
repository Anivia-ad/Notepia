import { describe, expect, it } from 'vitest'
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
  validateConfirmPassword,
  validateEmailAddress,
  validateLoginPassword,
  validateLoginUsername,
  validatePassword,
  validateRegisterUsername,
  validateVerificationCode,
} from '@/utils/validation'

describe('validation utilities', () => {
  it('validates login username without allowing blank or over-50 chars', () => {
    expect(validateLoginUsername('')).toBe('请输入账号')
    expect(validateLoginUsername('   ')).toBe('请输入账号')
    expect(validateLoginUsername('a')).toBeNull()
    expect(validateLoginUsername(`  ${'a'.repeat(USERNAME_MAX_LENGTH)}  `)).toBeNull()
    expect(validateLoginUsername('a'.repeat(USERNAME_MAX_LENGTH + 1))).toBe(
      '账号长度不能超过50个字符',
    )
  })

  it('validates login password without trimming spaces while rejecting blank or over-50 chars', () => {
    expect(validateLoginPassword('')).toBe('请输入密码')
    expect(validateLoginPassword('   ')).toBe('请输入密码')
    expect(validateLoginPassword(' 12345 ')).toBeNull()
    expect(validateLoginPassword('p'.repeat(PASSWORD_MAX_LENGTH))).toBeNull()
    expect(validateLoginPassword(` ${'p'.repeat(PASSWORD_MAX_LENGTH)}`)).toBe(
      '密码长度不能超过50个字符',
    )
  })

  it('validates register username length 3-50 after trim', () => {
    expect(validateRegisterUsername('')).toBe('请输入账号')
    expect(validateRegisterUsername('  ab  ')).toBe('账号长度应为3到50个字符')
    expect(validateRegisterUsername('  abc  ')).toBeNull()
    expect(validateRegisterUsername('u'.repeat(USERNAME_MAX_LENGTH))).toBeNull()
    expect(validateRegisterUsername('u'.repeat(USERNAME_MAX_LENGTH + 1))).toBe(
      '账号长度应为3到50个字符',
    )
  })

  it('validates email address format and max length 191', () => {
    expect(validateEmailAddress('')).toBe('请输入邮箱')
    expect(validateEmailAddress('   ')).toBe('请输入邮箱')
    expect(validateEmailAddress('invalid-email')).toBe('邮箱格式不正确')
    expect(validateEmailAddress('student@campus.edu')).toBeNull()
    expect(validateEmailAddress('  student@campus.edu  ')).toBeNull()

    const domain = '@campus.edu'
    const exactMaxLocal = 'a'.repeat(EMAIL_MAX_LENGTH - domain.length)
    expect(validateEmailAddress(`${exactMaxLocal}${domain}`)).toBeNull()
    expect(validateEmailAddress(`a${exactMaxLocal}${domain}`)).toBe('邮箱长度不能超过191个字符')
  })

  it('validates register/reset password 6-50 without trimming and checks confirm password', () => {
    expect(validatePassword('')).toBe('请输入密码')
    expect(validatePassword('      ')).toBe('请输入密码')
    expect(validatePassword('', '请输入新密码')).toBe('请输入新密码')
    expect(validatePassword('12345')).toBe('密码长度应为6到50个字符')
    expect(validatePassword(' 1234 ')).toBeNull()
    expect(validatePassword('p'.repeat(PASSWORD_MAX_LENGTH))).toBeNull()
    expect(validatePassword(` ${'p'.repeat(PASSWORD_MAX_LENGTH)}`)).toBe('密码长度应为6到50个字符')

    expect(validateConfirmPassword('secret123', '')).toBe('请再次输入密码')
    expect(validateConfirmPassword('secret123', 'secret124')).toBe('两次输入的密码不一致')
    expect(validateConfirmPassword(' secret ', 'secret')).toBe('两次输入的密码不一致')
    expect(validateConfirmPassword(' secret ', ' secret ')).toBeNull()
  })

  it('validates 6-digit verification code', () => {
    expect(validateVerificationCode('')).toBe('请输入验证码')
    expect(validateVerificationCode('   ')).toBe('请输入验证码')
    expect(validateVerificationCode('12345')).toBe('验证码必须为6位数字')
    expect(validateVerificationCode('12345a')).toBe('验证码必须为6位数字')
    expect(validateVerificationCode('1234567')).toBe('验证码必须为6位数字')
    expect(validateVerificationCode(' 012345 ')).toBeNull()
  })
})
