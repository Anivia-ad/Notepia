import type { LoginUser } from '@/types/user'

export const LOGIN_USER_KEY = 'loginUser'
export const ADMIN_USER_KEY = 'adminUser'
export const ADMIN_ROLE = 1

function hasLocalStorage(): boolean {
  return typeof localStorage !== 'undefined'
}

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
    typeof candidate.role === 'number' &&
    Number.isFinite(candidate.role)
  )
}

export function parseStoredUser(
  raw: string | null,
  requireAdmin = false,
): { user: LoginUser | null; shouldClear: boolean } {
  if (!raw) {
    return { user: null, shouldClear: false }
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isValidLoginUser(parsed)) {
      return { user: null, shouldClear: true }
    }
    if (requireAdmin && !isAdminUser(parsed)) {
      return { user: null, shouldClear: true }
    }
    return { user: parsed, shouldClear: false }
  } catch {
    return { user: null, shouldClear: true }
  }
}

export function readStoredUser(key: string, requireAdmin = false): LoginUser | null {
  if (!hasLocalStorage()) {
    return null
  }

  const raw = localStorage.getItem(key)
  const { user, shouldClear } = parseStoredUser(raw, requireAdmin)
  if (shouldClear) {
    localStorage.removeItem(key)
  }
  return user
}

export function writeStoredUser(key: string, user: LoginUser) {
  if (!hasLocalStorage()) {
    return
  }

  localStorage.setItem(key, JSON.stringify(user))
}

export function clearStoredUser(key: string) {
  if (!hasLocalStorage()) {
    return
  }

  localStorage.removeItem(key)
}

export function getLoginUser(): LoginUser | null {
  return readStoredUser(LOGIN_USER_KEY)
}

export function setLoginUser(loginUser: LoginUser) {
  writeStoredUser(LOGIN_USER_KEY, loginUser)
}

export function removeLoginUser() {
  clearStoredUser(LOGIN_USER_KEY)
}

export function getAdminUser(): LoginUser | null {
  return readStoredUser(ADMIN_USER_KEY, true)
}

export function setAdminUser(adminUser: LoginUser) {
  if (!isAdminUser(adminUser)) {
    clearStoredUser(ADMIN_USER_KEY)
    return
  }
  writeStoredUser(ADMIN_USER_KEY, adminUser)
}

export function removeAdminUser() {
  clearStoredUser(ADMIN_USER_KEY)
}

export function isLoggedIn() {
  return Boolean(getLoginUser()?.token)
}

export function isAdminUser(loginUser: Pick<LoginUser, 'role'> | null | undefined) {
  return loginUser?.role === ADMIN_ROLE
}

export function isAdmin() {
  return isAdminUser(getAdminUser())
}

export function isAdminLoggedIn() {
  const adminUser = getAdminUser()
  return Boolean(adminUser?.token && isAdminUser(adminUser))
}
