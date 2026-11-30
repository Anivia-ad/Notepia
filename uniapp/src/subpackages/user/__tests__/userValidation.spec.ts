import { describe, expect, it } from 'vitest'
import {
  BIO_MAX_LENGTH,
  NICKNAME_MAX_LENGTH,
  getTrimmedLength,
  isProfileFormDirty,
  sanitizeUserSettingsError,
  validateBio,
  validateConfirmNewPassword,
  validateDeleteAccountPassword,
  validateNewEmailForChange,
  validateNewPassword,
  validateOldPassword,
  validateSecurityVerificationCode,
  validateNickname,
} from '../utils/userValidation'

describe('userValidation', () => {
  it('validates nickname and bio limits without truncating over-limit text', () => {
    expect(getTrimmedLength('  林溪  ')).toBe(2)
    expect(validateNickname('')).toBeNull()
    expect(validateNickname(`  ${'a'.repeat(NICKNAME_MAX_LENGTH)}  `)).toBeNull()
    expect(validateNickname('a'.repeat(NICKNAME_MAX_LENGTH + 1))).toBe('昵称长度不能超过 50 个字符')

    expect(validateBio('')).toBeNull()
    expect(validateBio('b'.repeat(BIO_MAX_LENGTH))).toBeNull()
    expect(validateBio('b'.repeat(BIO_MAX_LENGTH + 1))).toBe('个人简介长度不能超过 500 个字符')

    expect(
      isProfileFormDirty({ nickname: ' 林溪 ', bio: ' 简介 ' }, { nickname: '林溪', bio: '简介' }),
    ).toBe(false)
    expect(
      isProfileFormDirty({ nickname: '林溪新', bio: '简介' }, { nickname: '林溪', bio: '简介' }),
    ).toBe(true)
  })

  it('validates passwords, same-email rejection, verification code, and deletion password', () => {
    expect(validateOldPassword('   ')).toBe('请输入当前密码')
    expect(validateOldPassword('x'.repeat(51))).toBe('当前密码长度不能超过 50 个字符')
    expect(validateOldPassword('old123')).toBeNull()

    expect(validateNewPassword('12345')).toBe('密码长度应为6到50个字符')
    expect(validateNewPassword('123456')).toBeNull()
    expect(validateConfirmNewPassword('123456', '123457')).toBe('两次输入的密码不一致')
    expect(validateConfirmNewPassword('123456', '123456')).toBeNull()

    expect(validateSecurityVerificationCode('12ab')).toBe('验证码必须为6位数字')
    expect(validateSecurityVerificationCode('123456')).toBeNull()

    expect(validateNewEmailForChange('bad-email', 'old@campus.edu')).toBe('邮箱格式不正确')
    expect(validateNewEmailForChange('OLD@campus.edu', 'old@campus.edu')).toBe(
      '新邮箱不能与当前绑定邮箱相同',
    )
    expect(validateNewEmailForChange('new@campus.edu', 'old@campus.edu')).toBeNull()

    expect(validateDeleteAccountPassword('')).toBe('请输入当前密码以确认注销')
    expect(validateDeleteAccountPassword('   ')).toBe('请输入当前密码以确认注销')
    expect(validateDeleteAccountPassword('pass123')).toBeNull()
  })

  it('sanitizes forbidden internal technical strings from error messages', () => {
    expect(sanitizeUserSettingsError('BUSINESS_ERROR: bad', '操作失败')).toBe('操作失败')
    expect(sanitizeUserSettingsError('uCharts Canvas NaN', '图表加载失败')).toBe('图表加载失败')
    expect(sanitizeUserSettingsError('旧密码错误', '操作失败')).toBe('旧密码错误')
  })
})
