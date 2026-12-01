export const NOTE_DETAIL_PAGE_URL = '/subpackages/note/detail'
export const NOTE_EDITOR_PAGE_URL = '/subpackages/note/editor'
export const ABOUT_PAGE_URL = '/subpackages/user/about'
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

export function buildNoteEditorUrl(options?: {
  id?: number | null
  courseId?: number | null
}): string {
  if (isValidPositiveId(options?.id)) {
    return `${NOTE_EDITOR_PAGE_URL}?id=${options.id}`
  }
  if (isValidPositiveId(options?.courseId)) {
    return `${NOTE_EDITOR_PAGE_URL}?courseId=${options.courseId}`
  }
  return NOTE_EDITOR_PAGE_URL
}

function navigateWithDetailLock(url: string, errorToast: string): boolean {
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
      url,
      fail: () => {
        releaseLock()
        uni.showToast({
          title: errorToast,
          icon: 'none',
        })
      },
      complete: releaseLock,
    })
    return true
  } catch {
    releaseLock()
    uni.showToast({
      title: errorToast,
      icon: 'none',
    })
    return false
  }
}

export function navigateToNoteDetail(noteId: number): boolean {
  if (!isValidPositiveId(noteId)) {
    uni.showToast({
      title: '笔记编号无效',
      icon: 'none',
    })
    return false
  }

  return navigateWithDetailLock(
    `${NOTE_DETAIL_PAGE_URL}?id=${noteId}`,
    '暂时无法打开笔记详情，请稍后重试',
  )
}

export function navigateToNoteEditor(options?: {
  id?: number | null
  courseId?: number | null
}): boolean {
  if (options?.id !== undefined && options.id !== null && !isValidPositiveId(options.id)) {
    uni.showToast({
      title: '笔记编号无效',
      icon: 'none',
    })
    return false
  }

  return navigateWithDetailLock(buildNoteEditorUrl(options), '暂时无法打开笔记编辑页，请稍后重试')
}

export function navigateToAbout(): boolean {
  return navigateWithDetailLock(ABOUT_PAGE_URL, '暂时无法打开关于页面，请稍后重试')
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
