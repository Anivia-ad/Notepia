import { beforeEach, describe, expect, it } from 'vitest'
import {
  VERIFICATION_CODE_TIMEOUT,
  getUserNotes,
  getUserProfile,
  getUserStats,
  login,
  register,
  resetPassword,
  sendVerificationCode,
} from '@/api/user'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { LoginUser, UserProfile, UserStats } from '@/types/user'

const sampleUser: LoginUser = {
  token: 'jwt-token',
  userId: 12,
  username: 'alice',
  email: 'alice@campus.edu',
  role: 0,
  avatar: null,
  nickname: '艾丽丝',
}

describe('user auth and read APIs', () => {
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

  it('sendVerificationCode trims email, routes EMAIL_CHANGE and PASSWORD_CHANGE to /user/verification/send-code, and preserves 15s timeout', async () => {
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

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.url).toBe('/api/user/verification/send-code')
      expect(options.timeout).toBe(VERIFICATION_CODE_TIMEOUT)
      expect(options.data).toEqual({
        purpose: 'EMAIL_CHANGE',
        email: 'next@campus.edu',
      })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })
    await sendVerificationCode('EMAIL_CHANGE', '  next@campus.edu  ')
  })

  it('calls getUserProfile, getUserStats, and getUserNotes with optional valid courseId', async () => {
    const profile: UserProfile = {
      userId: 12,
      username: 'alice',
      email: 'alice@campus.edu',
      avatar: null,
      nickname: '艾丽丝',
      bio: '计科笔记整理',
      role: 0,
    }
    const stats: UserStats = {
      totalNotes: 4,
      totalViews: 128,
      totalCollections: 0,
    }

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('GET')
      expect(options.url).toBe('/api/user/profile')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: profile } })
    })
    await expect(getUserProfile()).resolves.toEqual(profile)

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('GET')
      expect(options.url).toBe('/api/user/stats')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: stats } })
    })
    await expect(getUserStats()).resolves.toEqual(stats)

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('GET')
      expect(options.url).toBe('/api/user/notes')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: [] } })
    })
    await expect(getUserNotes()).resolves.toEqual([])

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('GET')
      expect(options.url).toBe('/api/user/notes?courseId=5')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: [] } })
    })
    await expect(getUserNotes({ courseId: 5 })).resolves.toEqual([])

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('GET')
      expect(options.url).toBe('/api/user/notes')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: [] } })
    })
    await expect(getUserNotes({ courseId: -1 })).resolves.toEqual([])
  })
})
