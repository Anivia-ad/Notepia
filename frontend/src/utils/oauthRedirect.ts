export const DEFAULT_OAUTH_REDIRECT = '/courses'

export function extractQueryString(value: unknown): string {
  const item = Array.isArray(value) ? value[0] : value
  return typeof item === 'string' ? item.trim() : ''
}

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) {
      return true
    }
  }
  return false
}

function isSafeEncodedForm(value: string): boolean {
  return (
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\') &&
    !hasControlCharacter(value)
  )
}

function stripQueryAndHash(value: string): string {
  const queryIndex = value.indexOf('?')
  const hashIndex = value.indexOf('#')
  let cutIndex = value.length
  if (queryIndex >= 0) {
    cutIndex = queryIndex
  }
  if (hashIndex >= 0 && hashIndex < cutIndex) {
    cutIndex = hashIndex
  }
  return value.slice(0, cutIndex)
}

function containsTraversalSegment(path: string): boolean {
  return path.split('/').some((segment) => segment === '.' || segment === '..')
}

function isAdminPath(path: string): boolean {
  const lower = path.toLowerCase()
  return lower === '/admin' || lower.startsWith('/admin/')
}

function decodeSafely(path: string): string | null {
  try {
    return decodeURIComponent(path)
  } catch {
    return null
  }
}

export function sanitizeOAuthRedirect(rawRedirect: unknown): string {
  const candidate = extractQueryString(rawRedirect)
  if (!candidate || !isSafeEncodedForm(candidate)) {
    return DEFAULT_OAUTH_REDIRECT
  }

  const pathOnly = stripQueryAndHash(candidate)
  if (containsTraversalSegment(pathOnly) || isAdminPath(pathOnly)) {
    return DEFAULT_OAUTH_REDIRECT
  }

  const decodedPath = decodeSafely(pathOnly)
  if (
    decodedPath === null ||
    !isSafeEncodedForm(decodedPath) ||
    containsTraversalSegment(decodedPath) ||
    isAdminPath(decodedPath)
  ) {
    return DEFAULT_OAUTH_REDIRECT
  }

  return candidate
}
