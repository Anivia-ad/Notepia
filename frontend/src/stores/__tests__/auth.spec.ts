import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import type { LoginUser } from '@/types/user'

const studentUser: LoginUser = {
  token: 'student-token-123',
  userId: 101,
  username: 'alice',
  email: 'alice@example.com',
  role: 0,
  avatar: null,
}

const adminUser: LoginUser = {
  token: 'admin-token-456',
  userId: 1,
  username: 'root',
  email: 'admin@example.com',
  role: 1,
  avatar: null,
}

describe('useAuthStore', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('hydrates valid loginUser and adminUser from localStorage', () => {
    localStorage.setItem('loginUser', JSON.stringify(studentUser))
    localStorage.setItem('adminUser', JSON.stringify(adminUser))

    const store = useAuthStore()

    expect(store.loginUser).toEqual(studentUser)
    expect(store.isLoggedIn).toBe(true)
    expect(store.adminUser).toEqual(adminUser)
    expect(store.isAdminLoggedIn).toBe(true)
  })

  it('clears corrupted JSON or malformed user payload from localStorage on init', () => {
    localStorage.setItem('loginUser', '{bad-json')
    localStorage.setItem(
      'adminUser',
      JSON.stringify({ token: '', userId: 'not-a-number', role: 1 }),
    )

    const store = useAuthStore()

    expect(store.loginUser).toBeNull()
    expect(store.isLoggedIn).toBe(false)
    expect(localStorage.getItem('loginUser')).toBeNull()

    expect(store.adminUser).toBeNull()
    expect(store.isAdminLoggedIn).toBe(false)
    expect(localStorage.getItem('adminUser')).toBeNull()
  })

  it('persists loginUser via setLoginUser and clears idempotently via clearLoginUser', () => {
    const store = useAuthStore()

    store.setLoginUser(studentUser)
    expect(store.loginUser).toEqual(studentUser)
    expect(store.isLoggedIn).toBe(true)
    expect(JSON.parse(localStorage.getItem('loginUser') || 'null')).toEqual(studentUser)

    store.clearLoginUser()
    store.clearLoginUser()
    expect(store.loginUser).toBeNull()
    expect(store.isLoggedIn).toBe(false)
    expect(localStorage.getItem('loginUser')).toBeNull()
  })

  it('enforces admin role boundary for adminUser and keeps user/admin domains isolated', () => {
    const store = useAuthStore()

    store.setAdminUser(studentUser)
    expect(store.adminUser).toBeNull()
    expect(store.isAdminLoggedIn).toBe(false)
    expect(localStorage.getItem('adminUser')).toBeNull()

    store.setAdminUser(adminUser)
    expect(store.adminUser).toEqual(adminUser)
    expect(store.isAdminLoggedIn).toBe(true)
    expect(store.loginUser).toBeNull()

    store.clearAdminUser()
    store.clearAdminUser()
    expect(store.adminUser).toBeNull()
    expect(store.isAdminLoggedIn).toBe(false)
    expect(localStorage.getItem('adminUser')).toBeNull()
  })

  it('rejects non-admin payload stored directly in localStorage under adminUser', () => {
    localStorage.setItem('adminUser', JSON.stringify(studentUser))

    const store = useAuthStore()

    expect(store.adminUser).toBeNull()
    expect(store.isAdminLoggedIn).toBe(false)
    expect(localStorage.getItem('adminUser')).toBeNull()
  })

  it('syncs loginUser and adminUser when storage events arrive from other tabs', () => {
    const store = useAuthStore()

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'loginUser',
        newValue: JSON.stringify(studentUser),
      }),
    )
    expect(store.loginUser).toEqual(studentUser)
    expect(store.isLoggedIn).toBe(true)

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'loginUser',
        newValue: null,
      }),
    )
    expect(store.loginUser).toBeNull()
    expect(store.isLoggedIn).toBe(false)

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'adminUser',
        newValue: JSON.stringify(adminUser),
      }),
    )
    expect(store.adminUser).toEqual(adminUser)
    expect(store.isAdminLoggedIn).toBe(true)

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: null,
        newValue: null,
      }),
    )
    expect(store.adminUser).toBeNull()
    expect(store.isAdminLoggedIn).toBe(false)
  })
})
