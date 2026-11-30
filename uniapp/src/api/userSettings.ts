import type { ApiResult } from '@/types/apiResult'
import type {
  AvatarUploadVO,
  ChangeEmailRequest,
  DeleteAccountRequest,
  UpdateUserRequest,
} from '@/types/user'
import {
  buildAuthHeaders,
  del,
  extractErrorMessage,
  handleAuthErrorStatus,
  put,
  resolveApiUrl,
  type RequestConfig,
} from '@/utils/request'

export const AVATAR_UPLOAD_TIMEOUT = 20000

export interface UploadAvatarConfig {
  silentError?: boolean
  timeout?: number
  header?: Record<string, string>
}

function buildUploadHeaders(extraHeaders?: Record<string, string>): Record<string, string> {
  const authHeaders = buildAuthHeaders()
  const headers: Record<string, string> = {}

  if (authHeaders.Authorization) {
    headers.Authorization = authHeaders.Authorization
  }

  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      if (key.toLowerCase() === 'content-type') {
        continue
      }
      headers[key] = value
    }
  }

  return headers
}

function parseUploadApiResult(raw: unknown): ApiResult<AvatarUploadVO> | null {
  let payload: unknown = raw
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) {
      return null
    }
    try {
      payload = JSON.parse(trimmed)
    } catch {
      return null
    }
  }

  if (typeof payload !== 'object' || payload === null) {
    return null
  }

  const candidate = payload as Partial<ApiResult<AvatarUploadVO>>
  if (typeof candidate.code !== 'number') {
    return null
  }

  return {
    code: candidate.code,
    errorCode: candidate.errorCode,
    message: typeof candidate.message === 'string' ? candidate.message : '',
    data: candidate.data as AvatarUploadVO,
  }
}

function showUploadToastIfAllowed(message: string, silentError?: boolean): void {
  if (!silentError) {
    uni.showToast({
      title: message,
      icon: 'none',
    })
  }
}

function resolveUploadedAvatarUrl(
  result: ApiResult<AvatarUploadVO>,
  config: UploadAvatarConfig | undefined,
): string | null {
  if (result.code !== 1) {
    const msg = result.message.trim() || '头像上传失败'
    showUploadToastIfAllowed(msg, config?.silentError)
    return null
  }
  const avatar = typeof result.data?.avatar === 'string' ? result.data.avatar.trim() : ''
  if (!avatar) {
    showUploadToastIfAllowed('头像上传响应缺少有效地址', config?.silentError)
    return null
  }
  return avatar
}

function handleUploadSuccess(
  res: UniApp.UploadFileSuccessCallbackResult,
  config: UploadAvatarConfig | undefined,
  resolve: (value: AvatarUploadVO) => void,
  reject: (reason: Error) => void,
): void {
  if (res.statusCode < 200 || res.statusCode >= 300) {
    handleUploadNonOkStatus(res, config, reject)
    return
  }

  const result = parseUploadApiResult(res.data)
  if (!result) {
    const msg = '响应格式异常，请稍后重试'
    showUploadToastIfAllowed(msg, config?.silentError)
    reject(new Error(msg))
    return
  }

  const avatar = resolveUploadedAvatarUrl(result, config)
  if (!avatar) {
    const msg = result.code !== 1 ? result.message.trim() || '头像上传失败' : '头像上传响应缺少有效地址'
    reject(new Error(msg))
    return
  }

  resolve({ avatar })
}

function handleUploadNonOkStatus(
  res: UniApp.UploadFileSuccessCallbackResult,
  config: UploadAvatarConfig | undefined,
  reject: (reason: Error) => void,
): void {
  const handled = handleAuthErrorStatus(res.statusCode)
  const msg =
    res.statusCode === 401
      ? '登录已过期，请重新登录'
      : res.statusCode === 403
        ? '没有权限访问该资源'
        : extractErrorMessage(res)

  if (!handled) {
    showUploadToastIfAllowed(msg, config?.silentError)
  }
  reject(new Error(msg))
}

function handleUploadFailure(
  err: unknown,
  config: UploadAvatarConfig | undefined,
  reject: (reason: Error) => void,
): void {
  let msg = extractErrorMessage(err)
  const rawErrMsg =
    typeof err === 'object' && err !== null && 'errMsg' in err
      ? String((err as { errMsg?: unknown }).errMsg ?? '').toLowerCase()
      : ''
  if (msg === '请求失败，请稍后重试' && rawErrMsg.includes('uploadfile:fail')) {
    msg = '网络异常，请检查连接后重试'
  }
  showUploadToastIfAllowed(msg, config?.silentError)
  reject(new Error(msg))
}

export function uploadUserAvatar(
  filePath: string,
  config?: UploadAvatarConfig,
): Promise<AvatarUploadVO> {
  const trimmedPath = typeof filePath === 'string' ? filePath.trim() : ''
  if (!trimmedPath) {
    const message = '请选择需要上传的头像图片'
    showUploadToastIfAllowed(message, config?.silentError)
    return Promise.reject(new Error(message))
  }

  const url = resolveApiUrl('/user/avatar')
  const header = buildUploadHeaders(config?.header)

  return new Promise<AvatarUploadVO>((resolve, reject) => {
    uni.uploadFile({
      url,
      filePath: trimmedPath,
      name: 'file',
      header,
      timeout: config?.timeout ?? AVATAR_UPLOAD_TIMEOUT,
      success: (res) => handleUploadSuccess(res, config, resolve, reject),
      fail: (err) => handleUploadFailure(err, config, reject),
    })
  })
}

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
