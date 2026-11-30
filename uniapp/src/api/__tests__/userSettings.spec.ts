import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { deleteNote } from '@/api/note'
import {
  changeUserEmail,
  deleteAccount,
  updateUserProfile,
  uploadUserAvatar,
} from '@/api/userSettings'
import { useAuthStore } from '@/stores/auth'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import { resetAuthRedirectLock } from '@/utils/request'

describe('userSettings and deleteNote APIs', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    setActivePinia(createPinia())
    resetAuthRedirectLock()
    uniMock = installUniMock()
  })

  afterEach(() => {
    resetAuthRedirectLock()
  })

  it('updateUserProfile strips email if passed unexpectedly and sends profile or password payload to PUT /api/user/profile', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('PUT')
      expect(options.url).toBe('/api/user/profile')
      expect(options.data).toEqual({
        nickname: '林溪',
        bio: '操作系统笔记',
      })
      expect(options.data).not.toHaveProperty('email')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })

    const payloadWithEmail = {
      nickname: '林溪',
      bio: '操作系统笔记',
      email: 'forbidden@campus.edu',
    } as Parameters<typeof updateUserProfile>[0]
    await expect(updateUserProfile(payloadWithEmail)).resolves.toBeNull()

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('PUT')
      expect(options.url).toBe('/api/user/profile')
      expect(options.data).toEqual({
        oldPassword: ' oldPass ',
        newPassword: ' newPass123 ',
        verificationCode: '123456',
      })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })

    await expect(
      updateUserProfile({
        oldPassword: ' oldPass ',
        newPassword: ' newPass123 ',
        verificationCode: ' 123456 ',
      }),
    ).resolves.toBeNull()
  })

  it('changeUserEmail sends trimmed newEmail and verificationCode to PUT /api/user/email', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('PUT')
      expect(options.url).toBe('/api/user/email')
      expect(options.data).toEqual({
        newEmail: 'next@campus.edu',
        verificationCode: '654321',
      })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })

    await expect(
      changeUserEmail({
        newEmail: '  next@campus.edu  ',
        verificationCode: ' 654321 ',
      }),
    ).resolves.toBeNull()
  })

  it('deleteAccount sends password via JSON body without trimming or leaking into query', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('DELETE')
      expect(options.url).toBe('/api/user/account')
      expect(options.url).not.toContain('secret')
      expect(options.header?.['Content-Type']).toBe('application/json')
      expect(options.data).toEqual({ password: ' secret-pass ' })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })

    await expect(deleteAccount(' secret-pass ')).resolves.toBeNull()
  })

  it('deleteNote sends DELETE /api/user/note/{id}', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('DELETE')
      expect(options.url).toBe('/api/user/note/42')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    })

    await expect(deleteNote(42)).resolves.toBeNull()
  })

  it('uploadUserAvatar uploads multipart file with Authorization only and parses AvatarUploadVO', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser({
      token: 'jwt-avatar-1',
      userId: 7,
      username: 'linxi',
      email: 'linxi@campus.edu',
      role: 0,
      avatar: '/images/default-avatar.png',
    })

    uniMock.uploadFile.mockImplementationOnce((options) => {
      expect(options.url).toBe('/api/user/avatar')
      expect(options.filePath).toBe('wxfile://tmp_avatar.png')
      expect(options.name).toBe('file')
      expect(options.header).toEqual({
        Authorization: 'Bearer jwt-avatar-1',
        'X-Trace': 'upload-1',
      })
      expect(
        Object.keys(options.header ?? {}).some((k) => k.toLowerCase() === 'content-type'),
      ).toBe(false)
      options.success?.({
        statusCode: 200,
        data: JSON.stringify({
          code: 1,
          message: 'success',
          data: { avatar: '/api/files/avatars/u7_new.png' },
        }),
      })
    })

    await expect(
      uploadUserAvatar('  wxfile://tmp_avatar.png  ', {
        header: {
          'Content-Type': 'application/json',
          'content-type': 'text/plain',
          'X-Trace': 'upload-1',
        },
      }),
    ).resolves.toEqual({ avatar: '/api/files/avatars/u7_new.png' })

    await expect(uploadUserAvatar('   ')).rejects.toThrow('请选择需要上传的头像图片')
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '请选择需要上传的头像图片',
      icon: 'none',
    })
  })

  it('uploadUserAvatar handles 401 redirect, business error, malformed payload, and uploadFile fail', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser({
      token: 'jwt-avatar-2',
      userId: 7,
      username: 'linxi',
      email: 'linxi@campus.edu',
      role: 0,
    })

    uniMock.uploadFile.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: JSON.stringify({ code: 0, message: '头像图片大小不能超过 2MB', data: null }),
      })
    })
    await expect(uploadUserAvatar('wxfile://big.png', { silentError: true })).rejects.toThrow(
      '头像图片大小不能超过 2MB',
    )
    expect(uniMock.showToast).not.toHaveBeenCalled()

    uniMock.uploadFile.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: 'not-json',
      })
    })
    await expect(uploadUserAvatar('wxfile://bad.png', { silentError: true })).rejects.toThrow(
      '响应格式异常，请稍后重试',
    )

    uniMock.uploadFile.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'uploadFile:fail network disconnected' })
    })
    await expect(uploadUserAvatar('wxfile://net.png', { silentError: true })).rejects.toThrow(
      '网络异常，请检查连接后重试',
    )

    uniMock.uploadFile.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 401,
        data: JSON.stringify({ code: 0, message: 'Unauthorized', data: null }),
      })
    })
    await expect(uploadUserAvatar('wxfile://unauth.png')).rejects.toThrow('登录已过期，请重新登录')
    expect(authStore.isLoggedIn).toBe(false)
    expect(uniMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/subpackages/auth/login' }),
    )
  })
})
