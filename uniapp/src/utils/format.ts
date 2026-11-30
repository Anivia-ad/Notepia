const LOCAL_DATE_PATTERN =
  /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.(\d{1,3})\d*)?)?)?$/
const ISO_DATE_PREFIX_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false
  }
  const check = new Date(Date.UTC(year, month - 1, day))
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  )
}

function isValidTimeParts(hour: number, minute: number, second: number): boolean {
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 && second >= 0 && second <= 59
}

function readOptionalInt(value: string | undefined, fallback = 0): number {
  return value !== undefined ? Number(value) : fallback
}

function parseLocalDateString(trimmed: string): Date | null {
  const match = LOCAL_DATE_PATTERN.exec(trimmed)
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = readOptionalInt(match[4])
  const minute = readOptionalInt(match[5])
  const second = readOptionalInt(match[6])
  const millisecond = match[7] !== undefined ? Number(match[7].padEnd(3, '0')) : 0

  if (!isValidCalendarDate(year, month, day) || !isValidTimeParts(hour, minute, second)) {
    return null
  }

  const parsed = new Date(year, month - 1, day, hour, minute, second, millisecond)
  const matchesCalendar =
    parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
  return matchesCalendar ? parsed : null
}

function parseIsoFallbackDate(trimmed: string): Date | null {
  const normalizedIso = trimmed
    .replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/, '$1T$2')
    .replace(/([+-]\d{2})(\d{2})$/, '$1:$2')

  const datePrefixMatch = ISO_DATE_PREFIX_PATTERN.exec(normalizedIso)
  if (datePrefixMatch) {
    const year = Number(datePrefixMatch[1])
    const month = Number(datePrefixMatch[2])
    const day = Number(datePrefixMatch[3])
    if (!isValidCalendarDate(year, month, day)) {
      return null
    }
  }

  const fallbackDate = new Date(normalizedIso)
  return Number.isNaN(fallbackDate.getTime()) ? null : fallbackDate
}

/**
 * 兼容微信小程序 iOS 的安全日期解析，避免 `new Date('YYYY-MM-DD HH:mm:ss')` 返回 Invalid Date。
 */
export function parseSafeDate(value: string | Date | null | undefined): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }

  if (LOCAL_DATE_PATTERN.test(trimmed)) {
    return parseLocalDateString(trimmed)
  }
  return parseIsoFallbackDate(trimmed)
}

export function formatDisplayDate(
  value: string | Date | null | undefined,
  fallback = '时间未知',
): string {
  const date = parseSafeDate(value)
  if (!date) {
    return fallback
  }

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}/${month}/${day}`
}

export function formatCompactNumber(num: number): string {
  if (typeof num !== 'number' || !Number.isFinite(num)) {
    return '0'
  }

  const safe = Math.max(0, num)
  if (safe >= 9950) {
    return `${(safe / 10000).toFixed(1)}万`
  }
  if (safe >= 1000) {
    return `${(safe / 1000).toFixed(1)}k`
  }
  return String(Math.floor(safe))
}

export function formatAuthorName(
  author: { nickname?: string | null; username?: string | null },
  fallback = '匿名同学',
): string {
  const nickname = typeof author.nickname === 'string' ? author.nickname.trim() : ''
  if (nickname.length > 0) {
    return nickname
  }

  const username = typeof author.username === 'string' ? author.username.trim() : ''
  if (username.length > 0) {
    return username
  }

  return fallback
}
