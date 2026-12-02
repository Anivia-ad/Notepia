import { describe, expect, it } from 'vitest'
import { resolveNavigationRedirect } from '../index'

describe('resolveNavigationRedirect WeChat admin isolation and desktop preservation', () => {
  it('blocks all /admin routes inside WeChat browser even if admin session exists', () => {
    expect(
      resolveNavigationRedirect(
        { path: '/admin', fullPath: '/admin', meta: { requireAuth: true, requireAdmin: true } },
        { isLoggedIn: true, isAdminLoggedIn: true, isWeChat: true },
      ),
    ).toBe('/courses')

    expect(
      resolveNavigationRedirect(
        { path: '/admin/login', fullPath: '/admin/login', meta: { adminPublicOnly: true } },
        { isLoggedIn: false, isAdminLoggedIn: false, isWeChat: true },
      ),
    ).toBe('/courses')

    expect(
      resolveNavigationRedirect(
        {
          path: '/admin/dashboard',
          fullPath: '/admin/dashboard',
          meta: { requireAuth: true, requireAdmin: true },
        },
        { isLoggedIn: true, isAdminLoggedIn: true, isWeChat: true },
      ),
    ).toBe('/courses')
  })

  it('redirects unauthenticated student protected routes in WeChat to /login with redirect query', () => {
    expect(
      resolveNavigationRedirect(
        { path: '/note/publish', fullPath: '/note/publish?courseId=3', meta: { requireAuth: true } },
        { isLoggedIn: false, isAdminLoggedIn: false, isWeChat: true },
      ),
    ).toEqual({
      path: '/login',
      query: { redirect: '/note/publish?courseId=3' },
    })
  })

  it('preserves desktop /admin auth and dashboard routing outside WeChat', () => {
    expect(
      resolveNavigationRedirect(
        {
          path: '/admin/notes',
          fullPath: '/admin/notes?page=2',
          meta: { requireAuth: true, requireAdmin: true },
        },
        { isLoggedIn: false, isAdminLoggedIn: false, isWeChat: false },
      ),
    ).toEqual({
      path: '/admin/login',
      query: { redirect: '/admin/notes?page=2' },
    })

    expect(
      resolveNavigationRedirect(
        {
          path: '/admin/notes',
          fullPath: '/admin/notes',
          meta: { requireAuth: true, requireAdmin: true },
        },
        { isLoggedIn: false, isAdminLoggedIn: true, isWeChat: false },
      ),
    ).toBeUndefined()

    expect(
      resolveNavigationRedirect(
        { path: '/admin/login', fullPath: '/admin/login', meta: { adminPublicOnly: true } },
        { isLoggedIn: false, isAdminLoggedIn: true, isWeChat: false },
      ),
    ).toBe('/admin/dashboard')
  })
})
