export const NOTE_DETAIL_PAGE_URL = '/subpackages/note/detail'
export const NOTES_TAB_URL = '/pages/notes/index'
export const NAVIGATE_LOCK_FALLBACK_MS = 1000

let isNavigatingToDetail = false
let navLockEpoch = 0
let navLockTimer: ReturnType<typeof setTimeout> | undefined

function clearNavLockTimer(): void {
  if (navLockTimer !== undefined) {
    clearTimeout(navLockTimer)
    navLockTimer = undefined
  }
}

export function resetNavigationLock(): void {
  navLockEpoch += 1
  isNavigatingToDetail = false
  clearNavLockTimer()
}

export function isValidPositiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function navigateToNoteDetail(noteId: number): boolean {
  if (!isValidPositiveId(noteId)) {
    uni.showToast({
      title: '笔记编号无效',
      icon: 'none',
    })
    return false
  }

  if (isNavigatingToDetail) {
    return false
  }

  isNavigatingToDetail = true
  const currentEpoch = navLockEpoch
  let lockReleased = false

  const releaseLock = () => {
    if (lockReleased || currentEpoch !== navLockEpoch) {
      return
    }
    lockReleased = true
    clearNavLockTimer()
    isNavigatingToDetail = false
  }

  navLockTimer = setTimeout(releaseLock, NAVIGATE_LOCK_FALLBACK_MS)

  try {
    uni.navigateTo({
      url: `${NOTE_DETAIL_PAGE_URL}?id=${noteId}`,
      fail: () => {
        releaseLock()
        uni.showToast({
          title: '暂时无法打开笔记详情，请稍后重试',
          icon: 'none',
        })
      },
      complete: releaseLock,
    })
    return true
  } catch {
    releaseLock()
    uni.showToast({
      title: '暂时无法打开笔记详情，请稍后重试',
      icon: 'none',
    })
    return false
  }
}

export function switchToNotesTab(options?: { onFail?: () => void }): boolean {
  try {
    uni.switchTab({
      url: NOTES_TAB_URL,
      fail: () => {
        options?.onFail?.()
        uni.showToast({
          title: '切换页面失败，请稍后重试',
          icon: 'none',
        })
      },
    })
    return true
  } catch {
    options?.onFail?.()
    uni.showToast({
      title: '切换页面失败，请稍后重试',
      icon: 'none',
    })
    return false
  }
}
