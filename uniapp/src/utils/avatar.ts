import { resolveApiUrl } from './httpTransport'

export const DEFAULT_AVATAR_PATH = '/images/default-avatar.png'

/**
 * 解析并规范化头像显示地址：
 * - 空值或内置默认占位路径返回 ''，由展示层回退到暖沙首字母圆圈
 * - http(s)://、wxfile://、data: 地址原样保留
 * - /api/ 开头的相对路径通过 resolveApiUrl 拼接 VITE_API_BASE_URL
 */
export function resolveAvatarUrl(rawAvatar?: string | null, baseUrlOverride?: string): string {
  if (typeof rawAvatar !== 'string') {
    return ''
  }
  const trimmed = rawAvatar.trim()
  if (!trimmed || trimmed === DEFAULT_AVATAR_PATH) {
    return ''
  }
  if (/^(?:https?:\/\/|wxfile:\/\/|data:)/i.test(trimmed)) {
    return trimmed
  }
  if (trimmed.startsWith('/api/')) {
    return resolveApiUrl(trimmed, baseUrlOverride)
  }
  return ''
}
