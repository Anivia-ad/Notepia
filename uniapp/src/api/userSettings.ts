import type { ChangeEmailRequest, DeleteAccountRequest, UpdateUserRequest } from '@/types/user'
import { del, put, type RequestConfig } from '@/utils/request'

export function updateUserProfile(data: UpdateUserRequest, config?: RequestConfig): Promise<void> {
  const payload: UpdateUserRequest = {}
  if (data.nickname !== undefined) {
    payload.nickname = data.nickname
  }
  if (data.bio !== undefined) {
    payload.bio = data.bio
  }
  if (data.oldPassword !== undefined) {
    payload.oldPassword = data.oldPassword
  }
  if (data.newPassword !== undefined) {
    payload.newPassword = data.newPassword
  }
  if (data.verificationCode !== undefined) {
    payload.verificationCode = data.verificationCode.trim()
  }

  return put<void, UpdateUserRequest>('/user/profile', payload, config)
}

export function changeUserEmail(data: ChangeEmailRequest, config?: RequestConfig): Promise<void> {
  return put<void, ChangeEmailRequest>(
    '/user/email',
    {
      newEmail: data.newEmail.trim(),
      verificationCode: data.verificationCode.trim(),
    },
    config,
  )
}

export function deleteAccount(password: string, config?: RequestConfig): Promise<void> {
  const body: DeleteAccountRequest = { password }
  return del<void>('/user/account', {
    ...config,
    data: body,
  })
}
