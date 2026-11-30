import type { LoginUser } from '@/types/user'

export const AUTH_TOKEN_KEY = 'notepia:token'
export const AUTH_USER_KEY = 'notepia:user'
export const DRAFT_STORAGE_KEY_PREFIX = 'notepia:draft:'
export const NOTE_CREATE_DRAFT_KEY_PREFIX = 'notepia:draft:note:create:'

export function isValidLoginUser(value: unknown): value is LoginUser {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const candidate = value as Partial<LoginUser>
  return (
    typeof candidate.token === 'string' &&
    candidate.token.trim().length > 0 &&
    typeof candidate.userId === 'number' &&
    Number.isFinite(candidate.userId) &&
    typeof candidate.username === 'string' &&
    (candidate.email === undefined ||
      candidate.email === null ||
      typeof candidate.email === 'string') &&
    typeof candidate.role === 'number' &&
    Number.isFinite(candidate.role)
  )
}

function safeGetStorageSync(key: string): unknown {
  try {
    return uni.getStorageSync(key)
  } catch {
    return null
  }
}

function safeSetStorageSync(key: string, value: string): void {
  try {
    uni.setStorageSync(key, value)
  } catch {
    // 忽略受限宿主环境的存储异常
  }
}

function safeRemoveStorageSync(key: string): void {
  try {
    uni.removeStorageSync(key)
  } catch {
    // 忽略受限宿主环境的存储异常
  }
}

export function getStoredUser(): LoginUser | null {
  const raw = safeGetStorageSync(AUTH_USER_KEY)
  if (raw === null || raw === undefined || raw === '') {
    return null
  }

  try {
    const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!isValidLoginUser(parsed)) {
      safeRemoveStorageSync(AUTH_USER_KEY)
      return null
    }
    return parsed
  } catch {
    safeRemoveStorageSync(AUTH_USER_KEY)
    return null
  }
}

export function getStoredToken(): string | null {
  const raw = safeGetStorageSync(AUTH_TOKEN_KEY)
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim()
  }

  if (raw !== null && raw !== undefined && raw !== '') {
    safeRemoveStorageSync(AUTH_TOKEN_KEY)
  }

  const user = getStoredUser()
  const fallbackToken = user?.token.trim() ?? ''
  return fallbackToken.length > 0 ? fallbackToken : null
}

export function saveAuthSession(user: LoginUser): void {
  safeSetStorageSync(AUTH_TOKEN_KEY, user.token.trim())
  safeSetStorageSync(AUTH_USER_KEY, JSON.stringify(user))
}

export function clearAuthSession(): void {
  safeRemoveStorageSync(AUTH_TOKEN_KEY)
  safeRemoveStorageSync(AUTH_USER_KEY)
}

/**
 * 账号注销成功后彻底清理本地登录态、指定用户草稿与全部残余 `notepia:draft:*` 缓存。
 */
export function clearAccountLocalState(userId?: number | null): void {
  clearAuthSession()

  if (typeof userId === 'number' && Number.isSafeInteger(userId) && userId > 0) {
    safeRemoveStorageSync(`${NOTE_CREATE_DRAFT_KEY_PREFIX}${userId}`)
  }
  safeRemoveStorageSync(`${NOTE_CREATE_DRAFT_KEY_PREFIX}guest`)

  try {
    if (typeof uni.getStorageInfoSync === 'function') {
      const info = uni.getStorageInfoSync()
      const keys = Array.isArray(info?.keys) ? info.keys : []
      for (const key of keys) {
        if (typeof key === 'string' && key.startsWith(DRAFT_STORAGE_KEY_PREFIX)) {
          safeRemoveStorageSync(key)
        }
      }
    }
  } catch {
    // 忽略受限宿主环境的存储枚举异常
  }
}
