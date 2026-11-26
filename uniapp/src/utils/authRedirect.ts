export const DEFAULT_AUTH_REDIRECT = '/pages/courses/index'
export const LOGIN_PAGE_URL = '/subpackages/auth/login'
export const REGISTER_PAGE_URL = '/subpackages/auth/register'
export const RESET_PASSWORD_PAGE_URL = '/subpackages/auth/reset-password'
export const AUTH_SUBPACKAGE_PREFIX = '/subpackages/auth/'

export const TABBAR_PAGE_PATHS: readonly string[] = [
  '/pages/courses/index',
  '/pages/notes/index',
  '/pages/mine/index',
]

interface PageInstanceLike {
  route?: unknown
  options?: unknown
  $page?: {
    fullPath?: unknown
  }
}

export function stripUrlQuery(url: string): string {
  return url.split(/[?#]/)[0] ?? url
}

export function isTabBarUrl(url: string): boolean {
  const pathname = stripUrlQuery(url).trim().toLowerCase()
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`
  return TABBAR_PAGE_PATHS.includes(normalized)
}

export function isAuthSubpackageRoute(route?: string): boolean {
  if (!route) {
    return false
  }
  const normalized = `/${route.trim().replace(/^\/+/, '')}`.toLowerCase()
  return normalized === '/subpackages/auth' || normalized.startsWith(AUTH_SUBPACKAGE_PREFIX)
}

export function decodeRedirectParam(raw: unknown): string {
  if (typeof raw !== 'string') {
    return ''
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    return ''
  }
  if (trimmed.startsWith('/')) {
    return trimmed
  }
  try {
    return decodeURIComponent(trimmed)
  } catch {
    return ''
  }
}

function hasUnsafePathSegments(pathname: string): boolean {
  const segments = pathname.split('/')
  return segments.some((segment) => {
    if (segment === '.' || segment === '..') {
      return true
    }
    try {
      const decodedSegment = decodeURIComponent(segment)
      return decodedSegment === '.' || decodedSegment === '..' || decodedSegment.includes('/')
    } catch {
      return true
    }
  })
}

/**
 * 校验并清洗认证回跳路径，拦截外部 URL、协议相对路径、路径穿越、/admin/** 与 /subpackages/auth/**。
 */
export function sanitizeAuthRedirect(
  rawRedirect: unknown,
  fallback = DEFAULT_AUTH_REDIRECT,
): string {
  if (typeof rawRedirect !== 'string') {
    return fallback
  }

  const trimmed = rawRedirect.trim()
  if (!trimmed) {
    return fallback
  }

  if (
    /[\u0000-\u001f\u007f]/.test(trimmed) ||
    trimmed.includes('\\') ||
    /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
  ) {
    return fallback
  }

  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback
  }

  const suffixIndex = trimmed.search(/[?#]/)
  const pathname = suffixIndex >= 0 ? trimmed.slice(0, suffixIndex) : trimmed
  const suffix = suffixIndex >= 0 ? trimmed.slice(suffixIndex) : ''

  let decodedPathname = pathname
  try {
    decodedPathname = decodeURIComponent(pathname)
  } catch {
    return fallback
  }

  if (
    /[\u0000-\u001f\u007f]/.test(decodedPathname) ||
    decodedPathname.includes('\\') ||
    decodedPathname.startsWith('//') ||
    decodedPathname.includes('//') ||
    hasUnsafePathSegments(pathname) ||
    hasUnsafePathSegments(decodedPathname)
  ) {
    return fallback
  }

  const lowerPath = decodedPathname.toLowerCase()
  if (
    lowerPath === '/admin' ||
    lowerPath.startsWith('/admin/') ||
    lowerPath === '/subpackages/auth' ||
    lowerPath.startsWith(AUTH_SUBPACKAGE_PREFIX)
  ) {
    return fallback
  }

  const isAllowedRoot = lowerPath.startsWith('/pages/') || lowerPath.startsWith('/subpackages/')
  if (!isAllowedRoot) {
    return fallback
  }

  return `${pathname.toLowerCase()}${suffix}`
}

export function resolveAuthRedirectOption(raw: unknown): string {
  const decoded = decodeRedirectParam(raw)
  if (!decoded) {
    return ''
  }
  return sanitizeAuthRedirect(decoded, '')
}

function buildPageFullPath(page: PageInstanceLike | undefined): string | null {
  const rawRoute = typeof page?.route === 'string' ? page.route.trim().replace(/^\/+/, '') : ''
  if (!rawRoute) {
    return null
  }

  const basePath = `/${rawRoute}`
  const pairs: string[] = []
  if (page?.options && typeof page.options === 'object') {
    for (const [key, value] of Object.entries(page.options as Record<string, unknown>)) {
      if (
        value === undefined ||
        value === null ||
        (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')
      ) {
        continue
      }
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    }
  }

  if (pairs.length > 0) {
    return `${basePath}?${pairs.join('&')}`
  }

  if (typeof page?.$page?.fullPath === 'string') {
    const candidate = page.$page.fullPath.trim()
    if (stripUrlQuery(candidate) === basePath) {
      return candidate
    }
  }

  return basePath
}

export function getCurrentPageRedirectPath(): string | null {
  if (typeof getCurrentPages !== 'function') {
    return null
  }

  try {
    const pages = getCurrentPages() as PageInstanceLike[]
    if (!Array.isArray(pages) || pages.length === 0) {
      return null
    }
    const topPage = pages[pages.length - 1]
    const fullPath = buildPageFullPath(topPage)
    if (!fullPath) {
      return null
    }
    const safePath = sanitizeAuthRedirect(fullPath, '')
    return safePath || null
  } catch {
    return null
  }
}

export function buildAuthPageUrl(pagePath: string, redirect?: string | null): string {
  if (!redirect || !redirect.trim()) {
    return pagePath
  }
  const safeRedirect = sanitizeAuthRedirect(redirect, '')
  if (!safeRedirect) {
    return pagePath
  }
  return `${pagePath}?redirect=${encodeURIComponent(safeRedirect)}`
}

function reLaunchSafely(url: string): void {
  try {
    uni.reLaunch({ url })
  } catch {
    // 忽略宿主导航异常
  }
}

export function switchAuthPage(pagePath: string, redirect?: string | null): void {
  const targetUrl = buildAuthPageUrl(pagePath, redirect)
  const fallbackNavigate = () => {
    try {
      uni.navigateTo({
        url: targetUrl,
        fail: () => {
          reLaunchSafely(targetUrl)
        },
      })
    } catch {
      reLaunchSafely(targetUrl)
    }
  }

  try {
    uni.redirectTo({
      url: targetUrl,
      fail: fallbackNavigate,
    })
  } catch {
    fallbackNavigate()
  }
}

function normalizeUrlForCompare(url: string): string {
  const withoutHash = url.split('#')[0] ?? ''
  const queryIndex = withoutHash.indexOf('?')
  if (queryIndex < 0) {
    return withoutHash
  }

  const pathname = withoutHash.slice(0, queryIndex)
  const rawQuery = withoutHash.slice(queryIndex + 1)
  if (!rawQuery) {
    return pathname
  }

  const pairs = rawQuery
    .split('&')
    .filter((part) => part.length > 0)
    .map((part) => {
      const eqIndex = part.indexOf('=')
      const key = eqIndex >= 0 ? part.slice(0, eqIndex) : part
      const value = eqIndex >= 0 ? part.slice(eqIndex + 1) : ''
      try {
        return `${encodeURIComponent(decodeURIComponent(key))}=${encodeURIComponent(decodeURIComponent(value))}`
      } catch {
        return part
      }
    })
    .sort()

  return pairs.length > 0 ? `${pathname}?${pairs.join('&')}` : pathname
}

function isPreviousPageMatchingTarget(targetUrl: string): boolean {
  if (typeof getCurrentPages !== 'function') {
    return false
  }

  try {
    const pages = getCurrentPages() as PageInstanceLike[]
    if (!Array.isArray(pages) || pages.length < 2) {
      return false
    }
    const previousPage = pages[pages.length - 2]
    const previousPath = buildPageFullPath(previousPage)
    if (!previousPath) {
      return false
    }
    return normalizeUrlForCompare(previousPath) === normalizeUrlForCompare(targetUrl)
  } catch {
    return false
  }
}

function switchToTabWithFallback(tabUrl: string): void {
  try {
    uni.switchTab({
      url: tabUrl,
      fail: () => {
        uni.reLaunch({ url: tabUrl })
      },
    })
  } catch {
    uni.reLaunch({ url: tabUrl })
  }
}

function redirectOrFallbackHome(targetUrl: string): void {
  try {
    uni.redirectTo({
      url: targetUrl,
      fail: () => {
        switchToTabWithFallback(DEFAULT_AUTH_REDIRECT)
      },
    })
  } catch {
    switchToTabWithFallback(DEFAULT_AUTH_REDIRECT)
  }
}

/**
 * 认证成功后执行安全回跳：
 * - TabBar 页剥离 query 后走 uni.switchTab
 * - 非 TabBar 页若栈顶上一页匹配目标路径则走 uni.navigateBack，否则走 uni.redirectTo
 * - 缺省或非法目标统一回退至 /pages/courses/index
 */
export function navigateAfterAuth(rawRedirect?: string | null): void {
  const safeTarget = sanitizeAuthRedirect(rawRedirect, DEFAULT_AUTH_REDIRECT)

  if (isTabBarUrl(safeTarget)) {
    switchToTabWithFallback(stripUrlQuery(safeTarget))
    return
  }

  if (isPreviousPageMatchingTarget(safeTarget)) {
    try {
      uni.navigateBack({
        delta: 1,
        fail: () => {
          redirectOrFallbackHome(safeTarget)
        },
      })
    } catch {
      redirectOrFallbackHome(safeTarget)
    }
    return
  }

  redirectOrFallbackHome(safeTarget)
}
