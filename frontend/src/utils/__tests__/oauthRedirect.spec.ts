import { describe, expect, it } from 'vitest'
import {
  DEFAULT_OAUTH_REDIRECT,
  buildOAuthAuthorizeUrl,
  buildWeChatMpAuthorizeUrl,
  extractQueryString,
  isAdminRoutePath,
  sanitizeOAuthRedirect,
  sanitizePostLoginRedirect,
} from '../oauthRedirect'

describe('extractQueryString', () => {
  it('extracts trimmed string or first element from query value', () => {
    expect(extractQueryString('  /notes/12  ')).toBe('/notes/12')
    expect(extractQueryString(['  /courses ', '/notes/1'])).toBe('/courses')
    expect(extractQueryString(undefined)).toBe('')
    expect(extractQueryString(null)).toBe('')
  })
})

describe('sanitizeOAuthRedirect', () => {
  it('allows safe in-app relative paths including queries and hashes', () => {
    expect(sanitizeOAuthRedirect('/courses')).toBe('/courses')
    expect(sanitizeOAuthRedirect('  /notes/12  ')).toBe('/notes/12')
    expect(sanitizeOAuthRedirect('/notes?courseId=3&page=2')).toBe('/notes?courseId=3&page=2')
    expect(sanitizeOAuthRedirect('/notes/12?aiTab=mindmap#top')).toBe('/notes/12?aiTab=mindmap#top')
    expect(sanitizeOAuthRedirect('/note/publish')).toBe('/note/publish')
    expect(sanitizeOAuthRedirect('/user/my-notes')).toBe('/user/my-notes')
    expect(sanitizeOAuthRedirect('/administrator-guide')).toBe('/administrator-guide')
  })

  it('falls back to /courses for missing, external, protocol-relative, traversal, or /admin paths', () => {
    expect(sanitizeOAuthRedirect(undefined)).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('   ')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('https://evil.example')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('http://evil.example/notes')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('javascript:alert(1)')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('courses')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('//evil.example')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('/\\evil.example')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('/admin')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('/admin/')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('/admin/dashboard')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('/ADMIN/notes')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('/%61dmin/dashboard')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('/notes/../admin/dashboard')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('/notes/12\r\nX:1')).toBe(DEFAULT_OAUTH_REDIRECT)
    expect(sanitizeOAuthRedirect('/%E0%A4%A')).toBe(DEFAULT_OAUTH_REDIRECT)
  })
})

describe('isAdminRoutePath, buildOAuthAuthorizeUrl, and sanitizePostLoginRedirect', () => {
  it('identifies /admin paths case-insensitively without false positives', () => {
    expect(isAdminRoutePath('/admin')).toBe(true)
    expect(isAdminRoutePath('/ADMIN/dashboard')).toBe(true)
    expect(isAdminRoutePath('/administrator-guide')).toBe(false)
    expect(isAdminRoutePath('/courses')).toBe(false)
  })

  it('builds WeChat MP authorize URL with encoded safe redirect and falls back on /admin or external URLs', () => {
    expect(buildWeChatMpAuthorizeUrl('/notes/42?aiTab=chat')).toBe(
      '/api/oauth/authorize/wechat_mp?redirect=%2Fnotes%2F42%3FaiTab%3Dchat',
    )
    expect(buildWeChatMpAuthorizeUrl('/admin/dashboard')).toBe(
      '/api/oauth/authorize/wechat_mp?redirect=%2Fcourses',
    )
    expect(buildWeChatMpAuthorizeUrl('https://evil.example/phish')).toBe(
      '/api/oauth/authorize/wechat_mp?redirect=%2Fcourses',
    )
    expect(buildOAuthAuthorizeUrl('github', '/note/publish')).toBe(
      '/api/oauth/authorize/github?redirect=%2Fnote%2Fpublish',
    )
  })

  it('allows safe /admin redirect only when allowAdmin is true and blocks external URLs', () => {
    expect(sanitizePostLoginRedirect('/admin/notes', { allowAdmin: false })).toBe(
      DEFAULT_OAUTH_REDIRECT,
    )
    expect(sanitizePostLoginRedirect('/admin/notes?page=2', { allowAdmin: true })).toBe(
      '/admin/notes?page=2',
    )
    expect(sanitizePostLoginRedirect('https://evil.example', { allowAdmin: true })).toBe(
      DEFAULT_OAUTH_REDIRECT,
    )
  })
})
