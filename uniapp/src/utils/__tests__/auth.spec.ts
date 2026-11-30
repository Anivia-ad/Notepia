import { beforeEach, describe, expect, it } from 'vitest'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { LoginUser } from '@/types/user'
import {
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  clearAccountLocalState,
  getStoredUser,
  isValidLoginUser,
  saveAuthSession,
} from '@/utils/auth'

const sampleUser: LoginUser = {
  token: 'jwt-linxi',
  userId: 9,
  username: 'linxi',
  email: 'linxi@campus.edu',
  role: 0,
  avatar: null,
  nickname: '林溪',
}

describe('auth utils clearAccountLocalState', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
  })

  it('clears auth session, user draft, guest draft, and all residual notepia:draft:* keys while preserving unrelated keys', () => {
    saveAuthSession(sampleUser)
    uniMock.storage.set('notepia:draft:note:create:9', '{"title":"draft"}')
    uniMock.storage.set('notepia:draft:note:create:10', '{"title":"other"}')
    uniMock.storage.set('notepia:draft:note:create:guest', '{"title":"guest"}')
    uniMock.storage.set('notepia:draft:extra', '1')
    uniMock.storage.set('notepia:theme', 'light')

    clearAccountLocalState(9)

    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)
    expect(uniMock.storage.has(AUTH_USER_KEY)).toBe(false)
    expect(uniMock.storage.has('notepia:draft:note:create:9')).toBe(false)
    expect(uniMock.storage.has('notepia:draft:note:create:10')).toBe(false)
    expect(uniMock.storage.has('notepia:draft:note:create:guest')).toBe(false)
    expect(uniMock.storage.has('notepia:draft:extra')).toBe(false)
    expect(uniMock.storage.get('notepia:theme')).toBe('light')
  })

  it('still cleans auth session and explicit user/guest draft when getStorageInfoSync throws', () => {
    saveAuthSession(sampleUser)
    uniMock.storage.set('notepia:draft:note:create:9', '{"title":"draft"}')
    uniMock.storage.set('notepia:draft:note:create:guest', '{"title":"guest"}')
    uniMock.getStorageInfoSync.mockImplementationOnce(() => {
      throw new Error('storage info unavailable')
    })

    clearAccountLocalState(9)

    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)
    expect(uniMock.storage.has(AUTH_USER_KEY)).toBe(false)
    expect(uniMock.storage.has('notepia:draft:note:create:9')).toBe(false)
    expect(uniMock.storage.has('notepia:draft:note:create:guest')).toBe(false)
  })

  it('accepts and preserves OAuth users with null, undefined, or empty email', () => {
    const nullEmailUser: LoginUser = { ...sampleUser, email: null }
    const undefinedEmailUser: LoginUser = {
      token: 'jwt-linxi',
      userId: 11,
      username: 'wxma_noemail',
      role: 0,
    }
    const emptyEmailUser: LoginUser = { ...sampleUser, email: '' }

    expect(isValidLoginUser(nullEmailUser)).toBe(true)
    expect(isValidLoginUser(undefinedEmailUser)).toBe(true)
    expect(isValidLoginUser(emptyEmailUser)).toBe(true)

    saveAuthSession(nullEmailUser)
    expect(getStoredUser()).toEqual(nullEmailUser)

    saveAuthSession(undefinedEmailUser)
    expect(getStoredUser()).toEqual(undefinedEmailUser)
  })
})
