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

export interface UniLoginMockOptions {
  provider?: string
  timeout?: number
  success?: (res: { code?: string; errMsg?: string }) => void
  fail?: (err: { errMsg?: string }) => void
  complete?: (res: { errMsg?: string }) => void
}

export interface UniUploadFileMockOptions {
  url: string
  filePath?: string
  name?: string
  header?: Record<string, string>
  formData?: Record<string, unknown>
  timeout?: number
  success?: (res: { statusCode: number; data: string; errMsg?: string }) => void
  fail?: (err: { errMsg?: string; code?: string; message?: string }) => void
  complete?: (res: { errMsg?: string }) => void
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
  confirmColor?: string
  success?: (res: { confirm: boolean; cancel: boolean }) => void
  fail?: (err: { errMsg: string }) => void
  complete?: (res: { errMsg: string }) => void
}

export interface UniToastMockOptions {
  title: string
  icon?: string
}

export interface UniChooseMessageFileItem {
  name: string
  path: string
  size: number
  time?: number
  type?: 'video' | 'image' | 'file'
}

export interface UniChooseMessageFileMockOptions {
  count: number
  type?: 'all' | 'video' | 'image' | 'file'
  extension?: string[]
  success?: (res: { tempFiles: UniChooseMessageFileItem[]; errMsg?: string }) => void
  fail?: (err: { errMsg?: string }) => void
  complete?: (res: { errMsg?: string }) => void
}

export interface UniChooseFileMockOptions {
  count?: number
  type?: 'image' | 'video' | 'all'
  extension?: string[]
  success?: (res: { tempFilePaths?: string | string[]; tempFiles: unknown }) => void
  fail?: (err: { errMsg?: string }) => void
  complete?: (res: { errMsg?: string }) => void
}

export interface UniReadFileMockOptions {
  filePath: string
  encoding?: string
  success?: (res: { data: string | ArrayBuffer }) => void
  fail?: (err: { errMsg?: string }) => void
  complete?: (res: { errMsg?: string }) => void
}

export interface UniNavigationBarTitleMockOptions {
  title: string
}

export interface UniStorageInfoMockResult {
  keys: string[]
  currentSize: number
  limitSize: number
}

export interface UniWindowInfoMockResult {
  pixelRatio: number
  windowWidth: number
  windowHeight: number
}

export interface UniMockController {
  storage: Map<string, string>
  request: ReturnType<typeof vi.fn<(options: UniRequestMockOptions) => void>>
  login: ReturnType<typeof vi.fn<(options: UniLoginMockOptions) => void>>
  uploadFile: ReturnType<typeof vi.fn<(options: UniUploadFileMockOptions) => void>>
  getStorageSync: ReturnType<typeof vi.fn<(key: string) => string>>
  setStorageSync: ReturnType<typeof vi.fn<(key: string, data: string) => void>>
  removeStorageSync: ReturnType<typeof vi.fn<(key: string) => void>>
  clearStorageSync: ReturnType<typeof vi.fn<() => void>>
  getStorageInfoSync: ReturnType<typeof vi.fn<() => UniStorageInfoMockResult>>
  showToast: ReturnType<typeof vi.fn<(options: UniToastMockOptions) => void>>
  showModal: ReturnType<typeof vi.fn<(options: UniModalMockOptions) => void>>
  navigateTo: ReturnType<typeof vi.fn<(options: UniNavigateMockOptions) => void>>
  redirectTo: ReturnType<typeof vi.fn<(options: UniNavigateMockOptions) => void>>
  navigateBack: ReturnType<typeof vi.fn<(options?: UniNavigateBackMockOptions) => void>>
  switchTab: ReturnType<typeof vi.fn<(options: UniNavigateMockOptions) => void>>
  reLaunch: ReturnType<typeof vi.fn<(options: UniNavigateMockOptions) => void>>
  stopPullDownRefresh: ReturnType<typeof vi.fn<() => void>>
  getSystemInfoSync: ReturnType<
    typeof vi.fn<() => { windowWidth: number; system: string; pixelRatio: number }>
  >
  getWindowInfo: ReturnType<typeof vi.fn<() => UniWindowInfoMockResult>>
  canIUse: ReturnType<typeof vi.fn<(schema: string) => boolean>>
  hideKeyboard: ReturnType<typeof vi.fn<() => void>>
  setNavigationBarTitle: ReturnType<
    typeof vi.fn<(options: UniNavigationBarTitleMockOptions) => void>
  >
  chooseMessageFile: ReturnType<typeof vi.fn<(options: UniChooseMessageFileMockOptions) => void>>
  chooseFile: ReturnType<typeof vi.fn<(options: UniChooseFileMockOptions) => void>>
  readFile: ReturnType<typeof vi.fn<(options: UniReadFileMockOptions) => void>>
  getFileSystemManager: ReturnType<
    typeof vi.fn<
      () => { readFile: ReturnType<typeof vi.fn<(options: UniReadFileMockOptions) => void>> }
    >
  >
  reset: () => void
}

export function installUniMock(): UniMockController {
  const storage = new Map<string, string>()

  const request = vi.fn<(options: UniRequestMockOptions) => void>()
  const login = vi.fn<(options: UniLoginMockOptions) => void>()
  const uploadFile = vi.fn<(options: UniUploadFileMockOptions) => void>()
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
  const getStorageInfoSync = vi.fn<() => UniStorageInfoMockResult>(() => ({
    keys: Array.from(storage.keys()),
    currentSize: 0,
    limitSize: 10240,
  }))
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
  const getSystemInfoSync = vi.fn<
    () => { windowWidth: number; system: string; pixelRatio: number }
  >(() => ({
    windowWidth: 375,
    system: 'iOS 17.0',
    pixelRatio: 2,
  }))
  const getWindowInfo = vi.fn<() => UniWindowInfoMockResult>(() => ({
    pixelRatio: 2,
    windowWidth: 375,
    windowHeight: 667,
  }))
  const canIUse = vi.fn<(schema: string) => boolean>(() => false)
  const hideKeyboard = vi.fn<() => void>()
  const setNavigationBarTitle = vi.fn<(options: UniNavigationBarTitleMockOptions) => void>()
  const chooseMessageFile = vi.fn<(options: UniChooseMessageFileMockOptions) => void>()
  const chooseFile = vi.fn<(options: UniChooseFileMockOptions) => void>()
  const readFile = vi.fn<(options: UniReadFileMockOptions) => void>()
  const getFileSystemManager = vi.fn(() => ({
    readFile,
  }))

  const uniStub = {
    request,
    login,
    uploadFile,
    getStorageSync,
    setStorageSync,
    removeStorageSync,
    clearStorageSync,
    getStorageInfoSync,
    showToast,
    showModal,
    navigateTo,
    redirectTo,
    navigateBack,
    switchTab,
    reLaunch,
    stopPullDownRefresh,
    getSystemInfoSync,
    getWindowInfo,
    canIUse,
    hideKeyboard,
    setNavigationBarTitle,
    chooseMessageFile,
    chooseFile,
    getFileSystemManager,
  }

  Object.defineProperty(globalThis, 'uni', {
    value: uniStub,
    writable: true,
    configurable: true,
  })

  return {
    storage,
    request,
    login,
    uploadFile,
    getStorageSync,
    setStorageSync,
    removeStorageSync,
    clearStorageSync,
    getStorageInfoSync,
    showToast,
    showModal,
    navigateTo,
    redirectTo,
    navigateBack,
    switchTab,
    reLaunch,
    stopPullDownRefresh,
    getSystemInfoSync,
    getWindowInfo,
    canIUse,
    hideKeyboard,
    setNavigationBarTitle,
    chooseMessageFile,
    chooseFile,
    readFile,
    getFileSystemManager,
    reset() {
      storage.clear()
      request.mockReset()
      login.mockReset()
      uploadFile.mockReset()
      getStorageSync.mockClear()
      setStorageSync.mockClear()
      removeStorageSync.mockClear()
      clearStorageSync.mockClear()
      getStorageInfoSync.mockClear()
      showToast.mockClear()
      showModal.mockClear()
      navigateTo.mockClear()
      redirectTo.mockClear()
      navigateBack.mockClear()
      switchTab.mockClear()
      reLaunch.mockClear()
      stopPullDownRefresh.mockClear()
      getSystemInfoSync.mockClear()
      getWindowInfo.mockClear()
      canIUse.mockClear()
      hideKeyboard.mockClear()
      setNavigationBarTitle.mockClear()
      chooseMessageFile.mockReset()
      chooseFile.mockReset()
      readFile.mockReset()
      getFileSystemManager.mockClear()
    },
  }
}
