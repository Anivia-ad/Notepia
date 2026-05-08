import type { LoginUser } from '@/types/user'

const LOGIN_USER_KEY = 'loginUser'
export const ADMIN_ROLE = 1

export function getLoginUser(): LoginUser | null {
  const loginUserText = localStorage.getItem(LOGIN_USER_KEY)

  if (!loginUserText) {
    return null
  }

  try {
    return JSON.parse(loginUserText) as LoginUser
  } catch {
    localStorage.removeItem(LOGIN_USER_KEY)
    return null
  }
}

export function setLoginUser(loginUser: LoginUser) {
  localStorage.setItem(LOGIN_USER_KEY, JSON.stringify(loginUser))
}

export function removeLoginUser() {
  localStorage.removeItem(LOGIN_USER_KEY)
}

export function isLoggedIn() {
  return Boolean(getLoginUser()?.token)
}

export function isAdminUser(loginUser: Pick<LoginUser, 'role'> | null | undefined) {
  return loginUser?.role === ADMIN_ROLE
}

export function isAdmin() {
  return isAdminUser(getLoginUser())
}
