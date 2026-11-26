import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { LoginUser } from '@/types/user'
import { clearAuthSession, getStoredToken, getStoredUser, saveAuthSession } from '@/utils/auth'
import { sanitizeAuthRedirect } from '@/utils/authRedirect'

/**
 * 学生端认证状态 Store（Storage Key 统一使用 notepia: 前缀）。
 */
export const useAuthStore = defineStore('auth', () => {
  const loginUser = ref<LoginUser | null>(getStoredUser())
  const storedToken = ref<string>(getStoredToken() ?? '')
  const pendingRedirect = ref<string>('')

  const token = computed(() => loginUser.value?.token || storedToken.value)
  const isLoggedIn = computed(() => token.value.trim().length > 0)
  const displayName = computed(() => {
    const nickname = loginUser.value?.nickname?.trim()
    if (nickname) {
      return nickname
    }
    const username = loginUser.value?.username?.trim()
    if (username) {
      return username
    }
    return ''
  })

  function setLoginUser(user: LoginUser): void {
    loginUser.value = user
    storedToken.value = user.token
    saveAuthSession(user)
  }

  function clearLoginUser(): void {
    loginUser.value = null
    storedToken.value = ''
    clearAuthSession()
  }

  function setPendingRedirect(rawRedirect?: string | null): string {
    if (!rawRedirect || !rawRedirect.trim()) {
      pendingRedirect.value = ''
      return ''
    }
    const safeRedirect = sanitizeAuthRedirect(rawRedirect)
    pendingRedirect.value = safeRedirect
    return safeRedirect
  }

  function consumePendingRedirect(): string {
    const target = pendingRedirect.value
    pendingRedirect.value = ''
    return target ? sanitizeAuthRedirect(target) : ''
  }

  function clearPendingRedirect(): void {
    pendingRedirect.value = ''
  }

  function logout(): void {
    clearLoginUser()
    clearPendingRedirect()
  }

  function hydrate(): LoginUser | null {
    const stored = getStoredUser()
    loginUser.value = stored
    storedToken.value = getStoredToken() ?? ''
    return stored
  }

  return {
    loginUser,
    storedToken,
    token,
    isLoggedIn,
    displayName,
    pendingRedirect,
    setLoginUser,
    clearLoginUser,
    setPendingRedirect,
    consumePendingRedirect,
    clearPendingRedirect,
    logout,
    hydrate,
  }
})
