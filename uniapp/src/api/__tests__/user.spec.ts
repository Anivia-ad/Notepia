import { beforeEach, describe, expect, it } from 'vitest'
import {
  VERIFICATION_CODE_TIMEOUT,
  login,
  register,
  resetPassword,
  sendVerificationCode,
} from '@/api/user'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { LoginUser } from '@/types/user'

const sampleUser: LoginUser = {
  token: 'jwt-token',
  userId: 12,
  username: 'alice',
  email: 'alice@campus.edu',
  role: 0,
  avatar: null,
  nickname: '艾丽丝',
}

describe('user auth API', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
  })

  it('calls login, register, and resetPassword with expected methods and endpoints', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('POST')
      expect(options.url).toBe('/api/user/login')
      expect(options.data).toEqual({ username: 'alice', password: ' secret ' })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: sampleUser } })
    })
    await expect(login({ username: 'alice', password: ' secret ' })).resolves.toEqual(sampleUser)

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('POST')
      expect(options.url).toBe('/api/user/register')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: sampleUser } })
    })
    await expect(
      register({
        username: 'alice',
        email: 'alice@campus.edu',
        password: 'password123',
        verificationCode: '123456',
      }),
    ).resolves.toEqual(sampleUser)

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('PUT')
      expect(options.url).toBe('/api/user/reset-password')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })
    await expect(
      resetPassword({
        email: 'alice@campus.edu',
        verificationCode: '123456',
        newPassword: 'newpassword123',
      }),
    ).resolves.toBeNull()
  })

  it('sendVerificationCode trims email, omits blank email or PASSWORD_CHANGE email, and preserves 15s timeout', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.url).toBe('/api/verification/send-code')
      expect(options.timeout).toBe(VERIFICATION_CODE_TIMEOUT)
      expect(options.data).toEqual({
        purpose: 'REGISTER',
        email: 'alice@campus.edu',
      })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })
    await sendVerificationCode('REGISTER', '  alice@campus.edu  ', { timeout: undefined })

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.url).toBe('/api/verification/send-code')
      expect(options.timeout).toBe(VERIFICATION_CODE_TIMEOUT)
      expect(options.data).toEqual({ purpose: 'PASSWORD_RESET' })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })
    await sendVerificationCode('PASSWORD_RESET', '   ')

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.url).toBe('/api/user/verification/send-code')
      expect(options.timeout).toBe(20000)
      expect(options.data).toEqual({ purpose: 'PASSWORD_CHANGE' })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })
    await sendVerificationCode('PASSWORD_CHANGE', 'ignored@campus.edu', { timeout: 20000 })
  })
})
