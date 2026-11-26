import { vi } from 'vitest'

export interface UniRequestMockOptions {
  url: string
  method?: string
  data?: unknown
  header?: Record<string, string>
  timeout?: number
  success?: (res: { statusCode: number; data: unknown; header?: Record<string, string> }) => void
  fail?: (err: { errMsg?: string; code?: string; message?: string }) => void
  complete?: (res: { errMsg: string }) => void
}

export interface UniNavigateMockOptions {
  url: string
  success?: (res: { errMsg: string }) => void
  fail?: (err: { errMsg: string }) => void
  complete?: (res: { errMsg: string }) => void
}

export interface UniNavigateBackMockOptions {
  delta?: number
  success?: (res: { errMsg: string }) => void
  fail?: (err: { errMsg: string }) => void
  complete?: (res: { errMsg: string }) => void
}

export interface UniModalMockOptions {
  title?: string
  content?: string
  showCancel?: boolean
  confirmText?: string
  cancelText?: string
  success?: (res: { confirm: boolean; cancel: boolean }) => void
  fail?: (err: { errMsg: string }) => void
  complete?: (res: { errMsg: string }) => void
}

export interface UniToastMockOptions {
  title: string
  icon?: string
}

export interface UniMockController {
  storage: Map<string, string>
  request: ReturnType<typeof vi.fn<(options: UniRequestMockOptions) => void>>
  getStorageSync: ReturnType<typeof vi.fn<(key: string) => string>>
  setStorageSync: ReturnType<typeof vi.fn<(key: string, data: string) => void>>
  removeStorageSync: ReturnType<typeof vi.fn<(key: string) => void>>
  clearStorageSync: ReturnType<typeof vi.fn<() => void>>
  showToast: ReturnType<typeof vi.fn<(options: UniToastMockOptions) => void>>
  showModal: ReturnType<typeof vi.fn<(options: UniModalMockOptions) => void>>
  navigateTo: ReturnType<typeof vi.fn<(options: UniNavigateMockOptions) => void>>
  redirectTo: ReturnType<typeof vi.fn<(options: UniNavigateMockOptions) => void>>
  navigateBack: ReturnType<typeof vi.fn<(options?: UniNavigateBackMockOptions) => void>>
  switchTab: ReturnType<typeof vi.fn<(options: UniNavigateMockOptions) => void>>
  reLaunch: ReturnType<typeof vi.fn<(options: UniNavigateMockOptions) => void>>
  stopPullDownRefresh: ReturnType<typeof vi.fn<() => void>>
  reset: () => void
}

export function installUniMock(): UniMockController {
  const storage = new Map<string, string>()

  const request = vi.fn<(options: UniRequestMockOptions) => void>()
  const getStorageSync = vi.fn<(key: string) => string>((key: string) => storage.get(key) ?? '')
  const setStorageSync = vi.fn<(key: string, data: string) => void>((key: string, data: string) => {
    storage.set(key, String(data))
  })
  const removeStorageSync = vi.fn<(key: string) => void>((key: string) => {
    storage.delete(key)
  })
  const clearStorageSync = vi.fn<() => void>(() => {
    storage.clear()
  })
  const showToast = vi.fn<(options: UniToastMockOptions) => void>()
  const showModal = vi.fn<(options: UniModalMockOptions) => void>((options) => {
    options.success?.({ confirm: false, cancel: true })
    options.complete?.({ errMsg: 'showModal:ok' })
  })
  const navigateTo = vi.fn<(options: UniNavigateMockOptions) => void>((options) => {
    const ok = { errMsg: 'navigateTo:ok' }
    options.success?.(ok)
    options.complete?.(ok)
  })
  const redirectTo = vi.fn<(options: UniNavigateMockOptions) => void>((options) => {
    const ok = { errMsg: 'redirectTo:ok' }
    options.success?.(ok)
    options.complete?.(ok)
  })
  const navigateBack = vi.fn<(options?: UniNavigateBackMockOptions) => void>((options) => {
    const ok = { errMsg: 'navigateBack:ok' }
    options?.success?.(ok)
    options?.complete?.(ok)
  })
  const switchTab = vi.fn<(options: UniNavigateMockOptions) => void>((options) => {
    const ok = { errMsg: 'switchTab:ok' }
    options.success?.(ok)
    options.complete?.(ok)
  })
  const reLaunch = vi.fn<(options: UniNavigateMockOptions) => void>((options) => {
    const ok = { errMsg: 'reLaunch:ok' }
    options.success?.(ok)
    options.complete?.(ok)
  })
  const stopPullDownRefresh = vi.fn<() => void>()

  const uniStub = {
    request,
    getStorageSync,
    setStorageSync,
    removeStorageSync,
    clearStorageSync,
    showToast,
    showModal,
    navigateTo,
    redirectTo,
    navigateBack,
    switchTab,
    reLaunch,
    stopPullDownRefresh,
  }

  Object.defineProperty(globalThis, 'uni', {
    value: uniStub,
    writable: true,
    configurable: true,
  })

  return {
    storage,
    request,
    getStorageSync,
    setStorageSync,
    removeStorageSync,
    clearStorageSync,
    showToast,
    showModal,
    navigateTo,
    redirectTo,
    navigateBack,
    switchTab,
    reLaunch,
    stopPullDownRefresh,
    reset() {
      storage.clear()
      request.mockReset()
      getStorageSync.mockClear()
      setStorageSync.mockClear()
      removeStorageSync.mockClear()
      clearStorageSync.mockClear()
      showToast.mockClear()
      showModal.mockClear()
      navigateTo.mockClear()
      redirectTo.mockClear()
      navigateBack.mockClear()
      switchTab.mockClear()
      reLaunch.mockClear()
      stopPullDownRefresh.mockClear()
    },
  }
}
