import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { LoginUser } from '@/types/user'
import { clearAuthSession, getStoredToken, getStoredUser, saveAuthSession } from '@/utils/auth'

/**
 * 学生端认证状态 Store（Storage Key 统一使用 notepia: 前缀）。
 */
export const useAuthStore = defineStore('auth', () => {
  const loginUser = ref<LoginUser | null>(getStoredUser())
  const storedToken = ref<string>(getStoredToken() ?? '')

  const token = computed(() => loginUser.value?.token || storedToken.value)
  const isLoggedIn = computed(() => token.value.trim().length > 0)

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

  function hydrate(): LoginUser | null {
    const stored = getStoredUser()
    loginUser.value = stored
    storedToken.value = getStoredToken() ?? ''
    return stored
  }

  return {
    loginUser,
    token,
    isLoggedIn,
    setLoginUser,
    clearLoginUser,
    hydrate,
  }
})
