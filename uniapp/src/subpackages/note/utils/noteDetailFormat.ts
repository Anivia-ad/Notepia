import { parseSafeDate } from '@/utils/format'

const POSITIVE_INT_PATTERN = /^[1-9]\d*$/
const EDIT_BADGE_THRESHOLD_MS = 60_000
const FORBIDDEN_TECHNICAL_PATTERN =
  /(?:BUSINESS_ERROR|AC\s*自动机|mp-html|\bNaN\b|\b401\b|\b500\b|Network Error|ECONNABORTED)/i

export function parsePositiveNoteId(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : null
  }
  if (typeof raw !== 'string') {
    return null
  }

  const trimmed = raw.trim()
  if (!POSITIVE_INT_PATTERN.test(trimmed)) {
    return null
  }

  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

/**
 * 使用 Array.from 安全提取首字，避免切碎 Emoji 代理对。
 */
export function getAvatarInitial(name: string | null | undefined, fallback = '匿'): string {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (!trimmed) {
    return fallback
  }
  const firstChar = Array.from(trimmed)[0]
  return firstChar || fallback
}

export function formatDetailDateTime(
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
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}/${month}/${day} ${hours}:${minutes}`
}

/**
 * 当 updateTime 有效且晚于 createTime 至少 1 分钟时返回 `· 编辑于 MM/DD`。
 */
export function formatEditedBadge(
  createTime: string | Date | null | undefined,
  updateTime: string | Date | null | undefined,
): string {
  const created = parseSafeDate(createTime)
  const updated = parseSafeDate(updateTime)
  if (!created || !updated) {
    return ''
  }

  if (updated.getTime() - created.getTime() < EDIT_BADGE_THRESHOLD_MS) {
    return ''
  }

  const month = String(updated.getMonth() + 1).padStart(2, '0')
  const day = String(updated.getDate()).padStart(2, '0')
  return `· 编辑于 ${month}/${day}`
}

export function sanitizeUserFacingMessage(message: unknown, fallback: string): string {
  if (typeof message !== 'string') {
    return fallback
  }
  const trimmed = message.trim()
  if (!trimmed || FORBIDDEN_TECHNICAL_PATTERN.test(trimmed)) {
    return fallback
  }
  return trimmed
}
