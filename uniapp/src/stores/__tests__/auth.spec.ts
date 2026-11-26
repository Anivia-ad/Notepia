import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { LoginUser } from '@/types/user'
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '@/utils/auth'
import { DEFAULT_AUTH_REDIRECT } from '@/utils/authRedirect'

const studentUser: LoginUser = {
  token: 'student-jwt',
  userId: 101,
  username: 'alice',
  email: 'alice@campus.edu',
  role: 0,
  avatar: null,
  nickname: '艾丽丝',
}

const adminRoleUser: LoginUser = {
  token: 'admin-as-student-jwt',
  userId: 1,
  username: 'admin',
  email: 'admin@campus.edu',
  role: 1,
  avatar: null,
  nickname: null,
}

describe('useAuthStore', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    setActivePinia(createPinia())
  })

  it('persists LoginUser, computes displayName, supports role = 1 student view, and clears session on logout', () => {
    const authStore = useAuthStore()
    expect(authStore.isLoggedIn).toBe(false)
    expect(authStore.displayName).toBe('')

    authStore.setLoginUser(studentUser)
    expect(authStore.isLoggedIn).toBe(true)
    expect(authStore.displayName).toBe('艾丽丝')
    expect(uniMock.storage.get(AUTH_TOKEN_KEY)).toBe(studentUser.token)
    expect(uniMock.storage.get(AUTH_USER_KEY)).toContain('alice@campus.edu')

    // role = 1 管理员账号在小程序端按普通学生会话正常保存并回落 username
    authStore.setLoginUser(adminRoleUser)
    expect(authStore.isLoggedIn).toBe(true)
    expect(authStore.loginUser?.role).toBe(1)
    expect(authStore.displayName).toBe('admin')

    authStore.setPendingRedirect('/subpackages/note/detail?id=7')
    expect(authStore.pendingRedirect).toBe('/subpackages/note/detail?id=7')

    authStore.logout()
    expect(authStore.isLoggedIn).toBe(false)
    expect(authStore.loginUser).toBeNull()
    expect(authStore.displayName).toBe('')
    expect(authStore.pendingRedirect).toBe('')
    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)
    expect(uniMock.storage.has(AUTH_USER_KEY)).toBe(false)
  })

  it('sanitizes and consumes pendingRedirect safely and supports hydrate across page shows', () => {
    const authStore = useAuthStore()

    expect(authStore.setPendingRedirect('https://evil.com')).toBe(DEFAULT_AUTH_REDIRECT)
    expect(authStore.consumePendingRedirect()).toBe(DEFAULT_AUTH_REDIRECT)
    expect(authStore.consumePendingRedirect()).toBe('')

    expect(authStore.setPendingRedirect('/pages/notes/index?courseId=3')).toBe(
      '/pages/notes/index?courseId=3',
    )
    expect(authStore.consumePendingRedirect()).toBe('/pages/notes/index?courseId=3')

    uniMock.storage.set(AUTH_TOKEN_KEY, studentUser.token)
    uniMock.storage.set(AUTH_USER_KEY, JSON.stringify(studentUser))
    expect(authStore.hydrate()).toEqual(studentUser)
    expect(authStore.isLoggedIn).toBe(true)
    expect(authStore.displayName).toBe('艾丽丝')
  })
})
