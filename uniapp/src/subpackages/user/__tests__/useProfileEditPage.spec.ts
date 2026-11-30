import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { LoginUser, UserProfile } from '@/types/user'
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '@/utils/auth'
import { resetAuthRedirectLock } from '@/utils/httpTransport'
import { useProfileEditPage } from '../composables/useProfileEditPage'

const userA: LoginUser = {
  token: 'jwt-a',
  userId: 9,
  username: 'linxi',
  email: 'linxi@campus.edu',
  role: 0,
  avatar: null,
  nickname: '林溪',
}

const userB: LoginUser = {
  token: 'jwt-b',
  userId: 10,
  username: 'chenyuan',
  email: 'chenyuan@campus.edu',
  role: 0,
  avatar: null,
  nickname: '陈远',
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('useProfileEditPage', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    setActivePinia(createPinia())
    uniMock = installUniMock()
    Object.defineProperty(globalThis, 'getCurrentPages', {
      value: () => [{ route: 'pages/mine/index' }, { route: 'subpackages/user/profile-edit' }],
      writable: true,
      configurable: true,
    })
  })

  afterEach(() => {
    resetAuthRedirectLock()
  })

  it('guards unauthenticated access with zero requests, initializes onShow after login, and resets on user switch', async () => {
    const authStore = useAuthStore()
    const scope = effectScope()
    const page = scope.run(() => useProfileEditPage())!

    page.handleLoad()
    expect(page.needsLogin.value).toBe(true)
    expect(uniMock.request).not.toHaveBeenCalled()

    page.handleRequestLogin()
    expect(authStore.pendingRedirect).toBe('/subpackages/user/profile-edit')
    expect(uniMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/subpackages/auth/login?redirect=%2Fsubpackages%2Fuser%2Fprofile-edit',
      }),
    )

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile') {
        const currentUid = authStore.loginUser?.userId ?? 9
        const data: UserProfile =
          currentUid === 9
            ? {
                userId: 9,
                username: 'linxi',
                email: 'linxi@campus.edu',
                avatar: null,
                nickname: '林溪',
                bio: '旧简介',
                role: 0,
              }
            : {
                userId: 10,
                username: 'chenyuan',
                email: 'chenyuan@campus.edu',
                avatar: null,
                nickname: '陈远',
                bio: 'B简介',
                role: 0,
              }
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data } })
      }
    })

    authStore.setLoginUser(userA)
    page.handleShow()
    await flushMicrotasks()

    expect(page.needsLogin.value).toBe(false)
    expect(page.form.nickname).toBe('林溪')
    expect(page.form.bio).toBe('旧简介')

    authStore.setLoginUser(userB)
    page.handleShow()
    await flushMicrotasks()
    expect(page.username.value).toBe('chenyuan')
    expect(page.form.bio).toBe('B简介')

    scope.stop()
  })

  it('blocks over-limit input without truncating, confirms dirty cancel, and syncs authStore + notepia:user + dual dirty flags on save', async () => {
    const authStore = useAuthStore()
    const noteFilterStore = useNoteFilterStore()
    authStore.setLoginUser(userA)

    let failSave = false
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile' && options.method === 'GET') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              userId: 9,
              username: 'linxi',
              email: 'linxi@campus.edu',
              avatar: null,
              nickname: '林溪',
              bio: '旧简介',
              role: 0,
            },
          },
        })
        return
      }
      if (options.url === '/api/user/profile' && options.method === 'PUT') {
        expect(options.data).not.toHaveProperty('email')
        if (failSave) {
          options.success?.({ statusCode: 200, data: { code: 0, message: '保存失败', data: null } })
          return
        }
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
      }
    })

    const scope = effectScope()
    const page = scope.run(() => useProfileEditPage())!
    page.handleLoad()
    await flushMicrotasks()

    // 超限不截断，阻断提交
    const longBio = '字'.repeat(501)
    page.updateBio(longBio)
    expect(page.form.bio).toBe(longBio)
    expect(page.isBioOverLimit.value).toBe(true)
    await expect(page.handleSubmit()).resolves.toBe(false)
    expect(page.fieldErrors.bio).toBe('个人简介长度不能超过 500 个字符')

    // 未保存离开轻确认：取消留在页面
    page.updateNickname('  林溪 · 计科  ')
    page.updateBio('  整理操作系统与数据库核心考点  ')
    expect(page.isDirty.value).toBe(true)

    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: false, cancel: true })
    })
    await expect(page.handleCancel()).resolves.toBe(false)
    expect(uniMock.navigateBack).not.toHaveBeenCalled()

    // 提交失败保留输入
    failSave = true
    await expect(page.handleSubmit()).resolves.toBe(false)
    expect(page.submitError.value).toBe('保存失败')
    expect(page.form.nickname).toBe('  林溪 · 计科  ')

    // 提交成功同步 store、notepia:user、双脏并返回
    failSave = false
    await expect(page.handleSubmit()).resolves.toBe(true)
    expect(authStore.loginUser?.nickname).toBe('林溪 · 计科')
    expect(authStore.loginUser?.bio).toBe('整理操作系统与数据库核心考点')
    expect(uniMock.storage.get(AUTH_USER_KEY)).toContain('林溪 · 计科')
    expect(noteFilterStore.notesDirty).toBe(true)
    expect(noteFilterStore.mineDirty).toBe(true)
    expect(uniMock.navigateBack).toHaveBeenCalledTimes(1)

    scope.stop()
  })

  it('handles load failure + retry, nickname over-limit, confirmed dirty cancel, token backfill, and same-user 401 re-login', async () => {
    const authStore = useAuthStore()
    uniMock.storage.set(AUTH_TOKEN_KEY, 'token-only-edit')

    let failLoadOnce = true
    let bioFromServer = '重试恢复后的简介'

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile' && options.method === 'GET') {
        if (failLoadOnce) {
          failLoadOnce = false
          options.fail?.({ errMsg: 'request:fail' })
        } else {
          options.success?.({
            statusCode: 200,
            data: {
              code: 1,
              message: 'ok',
              data: {
                userId: 9,
                username: 'linxi',
                email: 'linxi@campus.edu',
                avatar: null,
                nickname: '林溪',
                bio: bioFromServer,
                role: 0,
              },
            },
          })
        }
        return
      }
      if (options.url === '/api/user/profile' && options.method === 'PUT') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
      }
    })

    const scope = effectScope()
    const page = scope.run(() => useProfileEditPage())!
    page.handleLoad()
    await flushMicrotasks()

    expect(page.loadError.value).toBe('网络异常，请检查连接后重试')
    await expect(page.handleSubmit()).resolves.toBe(false)

    page.handleRetryLoad()
    await flushMicrotasks()
    expect(page.loadError.value).toBe('')
    expect(page.form.bio).toBe('重试恢复后的简介')
    expect(authStore.loginUser?.userId).toBe(9)

    // 昵称超限不截断，阻断提交
    const longNickname = '昵'.repeat(51)
    page.updateNickname(longNickname)
    expect(page.form.nickname).toBe(longNickname)
    expect(page.isNicknameOverLimit.value).toBe(true)
    await expect(page.handleSubmit()).resolves.toBe(false)
    expect(page.fieldErrors.nickname).toBe('昵称长度不能超过 50 个字符')

    // 确认放弃修改返回上一页
    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: true, cancel: false })
    })
    await expect(page.handleCancel()).resolves.toBe(true)
    expect(uniMock.navigateBack).toHaveBeenCalledTimes(1)

    // 同账号新 token 重登后重新加载资料
    bioFromServer = '401 重登新简介'
    authStore.setLoginUser({ ...userA, token: 'jwt-relogin-2' })
    page.handleShow()
    await flushMicrotasks()
    expect(page.form.bio).toBe('401 重登新简介')

    scope.stop()
  })

  it('supports WeChat avatar selection, dirty check, ordered upload-then-profile sync, avatar-only upload, failure rollback, and nickname review block', async () => {
    const authStore = useAuthStore()
    const noteFilterStore = useNoteFilterStore()
    authStore.setLoginUser(userA)

    let failUpload = false
    const callOrder: string[] = []

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile' && options.method === 'GET') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              userId: 9,
              username: 'linxi',
              email: 'linxi@campus.edu',
              avatar: '/images/default-avatar.png',
              nickname: '林溪',
              bio: '旧简介',
              role: 0,
            },
          },
        })
        return
      }
      if (options.url === '/api/user/profile' && options.method === 'PUT') {
        callOrder.push('put-profile')
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
      }
    })

    uniMock.uploadFile.mockImplementation((options) => {
      callOrder.push('upload-avatar')
      if (failUpload) {
        options.success?.({
          statusCode: 200,
          data: JSON.stringify({
            code: 0,
            message: '仅支持 JPG、PNG、WEBP 或 GIF 格式的头像图片',
            data: null,
          }),
        })
        return
      }
      options.success?.({
        statusCode: 200,
        data: JSON.stringify({
          code: 1,
          message: 'success',
          data: { avatar: '/api/files/avatars/u9_wechat.png' },
        }),
      })
    })

    const scope = effectScope()
    const page = scope.run(() => useProfileEditPage())!
    page.handleLoad()
    await flushMicrotasks()

    expect(page.avatarPreviewUrl.value).toBe('')
    expect(page.isDirty.value).toBe(false)

    // 选择新头像触发 isDirty，未保存取消弹出确认
    page.selectAvatar('wxfile://new_avatar.png')
    expect(page.hasPendingAvatar.value).toBe(true)
    expect(page.avatarPreviewUrl.value).toBe('wxfile://new_avatar.png')
    expect(page.isDirty.value).toBe(true)

    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: false, cancel: true })
    })
    await expect(page.handleCancel()).resolves.toBe(false)

    // 微信昵称安全审核不通过时阻断提交
    page.handleNicknameReview(false)
    await expect(page.handleSubmit()).resolves.toBe(false)
    expect(page.fieldErrors.nickname).toBe('该微信昵称暂未通过安全校验，请修改后重试')
    expect(uniMock.uploadFile).not.toHaveBeenCalled()

    page.updateNickname('林溪')
    page.handleNicknameReview(true)

    // 头像上传失败保留表单与待上传头像
    failUpload = true
    await expect(page.handleSubmit()).resolves.toBe(false)
    expect(page.submitError.value).toBe('仅支持 JPG、PNG、WEBP 或 GIF 格式的头像图片')
    expect(page.hasPendingAvatar.value).toBe(true)
    expect(callOrder).toEqual(['upload-avatar'])

    // 仅更换头像保存：上传头像后不冗余发 PUT /api/user/profile
    failUpload = false
    callOrder.length = 0
    await expect(page.handleSubmit()).resolves.toBe(true)
    expect(callOrder).toEqual(['upload-avatar'])
    expect(page.hasPendingAvatar.value).toBe(false)
    expect(authStore.loginUser?.avatar).toBe('/api/files/avatars/u9_wechat.png')
    expect(uniMock.storage.get(AUTH_USER_KEY)).toContain('/api/files/avatars/u9_wechat.png')
    expect(noteFilterStore.notesDirty).toBe(true)
    expect(noteFilterStore.mineDirty).toBe(true)

    // 同时修改新头像与昵称：先上传头像再更新文本资料
    noteFilterStore.reset()
    callOrder.length = 0
    page.selectAvatar('wxfile://second_avatar.png')
    page.updateNickname('微信林溪')
    uniMock.uploadFile.mockImplementationOnce((options) => {
      callOrder.push('upload-avatar')
      options.success?.({
        statusCode: 200,
        data: JSON.stringify({
          code: 1,
          message: 'success',
          data: { avatar: '/api/files/avatars/u9_second.png' },
        }),
      })
    })
    await expect(page.handleSubmit()).resolves.toBe(true)
    expect(callOrder).toEqual(['upload-avatar', 'put-profile'])
    expect(authStore.loginUser?.avatar).toBe('/api/files/avatars/u9_second.png')
    expect(authStore.loginUser?.nickname).toBe('微信林溪')

    scope.stop()
  })

  it('clears User A form inputs and pending avatar immediately on 401 so User B sees no stale profile', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser(userA)

    let mode: 'okA' | 'fail401' | 'failB' = 'okA'
    uniMock.request.mockImplementation((options) => {
      if (mode === 'fail401') {
        options.success?.({ statusCode: 401, data: { code: 0, message: '未登录' } })
        return
      }
      if (mode === 'failB') {
        options.fail?.({ errMsg: 'request:fail' })
        return
      }
      options.success?.({
        statusCode: 200,
        data: {
          code: 1,
          message: 'ok',
          data: {
            userId: 9,
            username: 'linxi',
            email: 'linxi@campus.edu',
            avatar: null,
            nickname: '林溪',
            bio: 'UserA个人简介',
            role: 0,
          },
        },
      })
    })

    const scope = effectScope()
    const page = scope.run(() => useProfileEditPage())!
    page.handleLoad()
    await flushMicrotasks()

    page.updateNickname('UserA待保存昵称')
    page.selectAvatar('wxfile://tmp_user_a.png')

    mode = 'fail401'
    page.handleRetryLoad()
    await flushMicrotasks()

    expect(page.needsLogin.value).toBe(true)
    expect(page.username.value).toBe('')
    expect(page.email.value).toBe('')
    expect(page.form.nickname).toBe('')
    expect(page.form.bio).toBe('')
    expect(page.hasPendingAvatar.value).toBe(false)

    mode = 'failB'
    authStore.setLoginUser(userB)
    page.handleShow()
    await flushMicrotasks()

    expect(page.form.nickname).toBe('')
    expect(page.form.bio).toBe('')
    expect(page.hasPendingAvatar.value).toBe(false)

    scope.stop()
  })
})
