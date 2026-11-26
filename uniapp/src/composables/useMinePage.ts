import { computed, getCurrentScope, onScopeDispose } from 'vue'
import { useAuthStore } from '@/stores/auth'
import {
  DEFAULT_AUTH_REDIRECT,
  LOGIN_PAGE_URL,
  REGISTER_PAGE_URL,
  buildAuthPageUrl,
} from '@/utils/authRedirect'

export const MINE_PAGE_URL = '/pages/mine/index'
export const PROFILE_EDIT_PAGE_URL = '/subpackages/user/profile-edit'
export const MINE_NAVIGATE_LOCK_MS = 1000

export function useMinePage() {
  const authStore = useAuthStore()

  const studentDisplayName = computed(() => authStore.displayName || '已登录同学')
  const avatarInitial = computed(() => {
    const firstChar = Array.from(studentDisplayName.value.trim())[0] ?? ''
    return firstChar ? firstChar.toUpperCase() : '学'
  })

  let isNavigating = false
  let navTimer: ReturnType<typeof setTimeout> | undefined

  function clearNavTimer(): void {
    if (navTimer !== undefined) {
      clearTimeout(navTimer)
      navTimer = undefined
    }
  }

  function releaseNavLock(): void {
    clearNavTimer()
    isNavigating = false
  }

  function runLockedNavigation(invoke: (done: () => void) => void): boolean {
    if (isNavigating) {
      return false
    }
    isNavigating = true
    let released = false
    const done = () => {
      if (released) {
        return
      }
      released = true
      releaseNavLock()
    }

    navTimer = setTimeout(done, MINE_NAVIGATE_LOCK_MS)
    try {
      invoke(done)
      return true
    } catch {
      done()
      return false
    }
  }

  function handleShow(): void {
    releaseNavLock()
    authStore.hydrate()
  }

  function navigateWithLock(url: string): boolean {
    return runLockedNavigation((done) => {
      uni.navigateTo({
        url,
        fail: done,
        complete: done,
      })
    })
  }

  function goToLogin(): boolean {
    return navigateWithLock(buildAuthPageUrl(LOGIN_PAGE_URL, MINE_PAGE_URL))
  }

  function goToRegister(): boolean {
    return navigateWithLock(buildAuthPageUrl(REGISTER_PAGE_URL, MINE_PAGE_URL))
  }

  function goToProfileEdit(): boolean {
    return navigateWithLock(PROFILE_EDIT_PAGE_URL)
  }

  function goToCoursesTab(): boolean {
    return runLockedNavigation((done) => {
      uni.switchTab({
        url: DEFAULT_AUTH_REDIRECT,
        fail: done,
        complete: done,
      })
    })
  }

  function handleLogout(): void {
    uni.showModal({
      title: '退出登录',
      content: '确认退出当前账号吗？退出后仍可继续匿名浏览课程与笔记。',
      confirmText: '退出登录',
      success: (res) => {
        if (!res.confirm) {
          return
        }
        authStore.logout()
        uni.showToast({
          title: '已退出登录',
          icon: 'none',
        })
      },
    })
  }

  if (getCurrentScope()) {
    onScopeDispose(releaseNavLock)
  }

  return {
    authStore,
    studentDisplayName,
    avatarInitial,
    handleShow,
    goToLogin,
    goToRegister,
    goToProfileEdit,
    goToCoursesTab,
    handleLogout,
  }
}
