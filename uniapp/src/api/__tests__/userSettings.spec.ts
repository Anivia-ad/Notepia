import { beforeEach, describe, expect, it } from 'vitest'
import { deleteNote } from '@/api/note'
import { changeUserEmail, deleteAccount, updateUserProfile } from '@/api/userSettings'
import { installUniMock, type UniMockController } from '@/test/uniMock'

describe('userSettings and deleteNote APIs', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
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
})
