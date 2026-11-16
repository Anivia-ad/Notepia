import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { LoginUser } from '@/types/user'
import {
  ADMIN_USER_KEY,
  LOGIN_USER_KEY,
  clearStoredUser,
  isAdminUser,
  parseStoredUser,
  readStoredUser,
  writeStoredUser,
} from '@/utils/auth'

/**
 * 认证状态 Store：隔离普通用户与后台管理员登录态，并与 localStorage 持久化同步。
 */
export const useAuthStore = defineStore('auth', () => {
  const loginUser = ref<LoginUser | null>(readStoredUser(LOGIN_USER_KEY))
  const adminUser = ref<LoginUser | null>(readStoredUser(ADMIN_USER_KEY, true))

  const isLoggedIn = computed(() => Boolean(loginUser.value?.token))
  const isAdminLoggedIn = computed(() =>
    Boolean(adminUser.value?.token && isAdminUser(adminUser.value)),
  )

  function setLoginUser(user: LoginUser) {
    loginUser.value = user
    writeStoredUser(LOGIN_USER_KEY, user)
  }

  function clearLoginUser() {
    loginUser.value = null
    clearStoredUser(LOGIN_USER_KEY)
  }

  function setAdminUser(user: LoginUser) {
    if (!isAdminUser(user)) {
      clearAdminUser()
      return
    }
    adminUser.value = user
    writeStoredUser(ADMIN_USER_KEY, user)
  }

  function clearAdminUser() {
    adminUser.value = null
    clearStoredUser(ADMIN_USER_KEY)
  }

  function syncFromStorage(event?: StorageEvent) {
    if (!event || event.key === null) {
      loginUser.value = readStoredUser(LOGIN_USER_KEY)
      adminUser.value = readStoredUser(ADMIN_USER_KEY, true)
      return
    }

    if (event.key === LOGIN_USER_KEY) {
      const { user, shouldClear } = parseStoredUser(event.newValue)
      if (shouldClear) {
        clearStoredUser(LOGIN_USER_KEY)
      }
      loginUser.value = user
      return
    }

    if (event.key === ADMIN_USER_KEY) {
      const { user, shouldClear } = parseStoredUser(event.newValue, true)
      if (shouldClear) {
        clearStoredUser(ADMIN_USER_KEY)
      }
      adminUser.value = user
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', syncFromStorage)
  }

  return {
    adminUser,
    clearAdminUser,
    clearLoginUser,
    isAdminLoggedIn,
    isLoggedIn,
    loginUser,
    setAdminUser,
    setLoginUser,
    syncFromStorage,
  }
})
