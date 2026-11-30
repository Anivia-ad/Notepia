import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_AVATAR_PATH, resolveAvatarUrl } from '@/utils/avatar'

describe('avatar url resolver', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns empty string for nullish, empty, default placeholder, or unknown relative paths', () => {
    expect(resolveAvatarUrl(undefined)).toBe('')
    expect(resolveAvatarUrl(null)).toBe('')
    expect(resolveAvatarUrl('')).toBe('')
    expect(resolveAvatarUrl('   ')).toBe('')
    expect(resolveAvatarUrl(DEFAULT_AVATAR_PATH)).toBe('')
    expect(resolveAvatarUrl(`  ${DEFAULT_AVATAR_PATH}  `)).toBe('')
    expect(resolveAvatarUrl('/static/avatar.png')).toBe('')
    expect(resolveAvatarUrl('avatar.png')).toBe('')
  })

  it('preserves http(s), wxfile, and data URLs verbatim after trimming', () => {
    expect(resolveAvatarUrl('  https://cdn.example.com/u1.png  ')).toBe(
      'https://cdn.example.com/u1.png',
    )
    expect(resolveAvatarUrl('http://tmp/wx_avatar_01.jpg')).toBe('http://tmp/wx_avatar_01.jpg')
    expect(resolveAvatarUrl('wxfile://tmp_avatar_02.png')).toBe('wxfile://tmp_avatar_02.png')
    expect(resolveAvatarUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA')
  })

  it('resolves /api/* relative avatar paths against base URL override or env', () => {
    expect(resolveAvatarUrl('/api/files/avatars/u1_abc.png', 'https://api.notepia.cn/api')).toBe(
      'https://api.notepia.cn/api/files/avatars/u1_abc.png',
    )
    expect(resolveAvatarUrl('/api/files/avatars/u1_abc.png', 'http://localhost:8080')).toBe(
      'http://localhost:8080/api/files/avatars/u1_abc.png',
    )

    vi.stubEnv('VITE_API_BASE_URL', 'https://campus.notepia.cn/api/')
    expect(resolveAvatarUrl('/api/files/avatars/u2_xyz.webp')).toBe(
      'https://campus.notepia.cn/api/files/avatars/u2_xyz.webp',
    )
  })
})
