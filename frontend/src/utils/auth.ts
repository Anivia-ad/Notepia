import type { LoginUser } from '@/types/user'

const LOGIN_USER_KEY = 'loginUser'
const ADMIN_USER_KEY = 'adminUser'
export const ADMIN_ROLE = 1

function getStoredUser(key: string): LoginUser | null {
  const loginUserText = localStorage.getItem(key)

  if (!loginUserText) {
    return null
  }

  try {
    return JSON.parse(loginUserText) as LoginUser
  } catch {
    localStorage.removeItem(key)
    return null
  }
}

export function getLoginUser(): LoginUser | null {
  return getStoredUser(LOGIN_USER_KEY)
}

export function setLoginUser(loginUser: LoginUser) {
  localStorage.setItem(LOGIN_USER_KEY, JSON.stringify(loginUser))
}

export function removeLoginUser() {
  localStorage.removeItem(LOGIN_USER_KEY)
}

export function getAdminUser(): LoginUser | null {
  return getStoredUser(ADMIN_USER_KEY)
}

export function setAdminUser(adminUser: LoginUser) {
  localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(adminUser))
}

export function removeAdminUser() {
  localStorage.removeItem(ADMIN_USER_KEY)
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
  return Boolean(getAdminUser()?.token && isAdminUser(getAdminUser()))
}
