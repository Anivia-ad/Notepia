import type { LoginUser, WeChatMiniappLoginDTO } from '@/types/user'
import { post, type RequestConfig } from '@/utils/request'

export const WECHAT_AUTH_DEFAULT_ERROR = '微信登录暂时失败，请检查网络后重试或使用账号密码登录'
export const WECHAT_AUTH_CODE_ERROR = '未能获取微信登录凭证，请稍后重试或使用账号密码登录'
export const WECHAT_AUTH_UNAVAILABLE_ERROR = '微信快捷登录暂不可用，请稍后重试或使用账号密码登录'
export const WECHAT_AUTH_VERIFY_ERROR = '微信身份校验未通过，请重新点击或使用账号密码登录'
export const WECHAT_PROFILE_SETUP_DEFAULT_ERROR = '头像或昵称同步失败，请稍后重试'

export type WechatLoginCodeResult =
  { status: 'ok'; code: string } | { status: 'cancelled' } | { status: 'error'; message: string }

const TECHNICAL_AUTH_TERM_PATTERN =
  /(?:openid|unionid|session_key|sessionkey|errcode|errmsg|appsecret|code2session|jscode2session|wechat_miniapp|business_error|econn|\b401\b|\b403\b|\b500\b|timeout|timed out|time out|request:fail|uploadfile:fail|network error|errMsg)/i

const TRANSPORT_DEFAULT_MESSAGES = new Set([
  '请求超时，请稍后重试',
  '网络异常，请检查连接后重试',
  '网关超时，请稍后重试',
  '请求失败，请稍后重试',
  '响应格式异常，请稍后重试',
  '请求失败',
])

const TRANSPORT_UNAVAILABLE_MESSAGES = new Set([
  '服务暂时不可用，请稍后重试',
  '网关异常，请稍后重试',
])

const CANCEL_LOGIN_PATTERN = /(?:cancel|auth\s*deny|auth_deny|user\s*denied|\bdeny\b|取消)/i

export function isWechatLoginCancelMessage(errMsg?: string): boolean {
  if (typeof errMsg !== 'string') {
    return false
  }
  return CANCEL_LOGIN_PATTERN.test(errMsg)
}

const VERIFY_TECH_KEYWORDS = [
  '40029',
  '40163',
  'openid',
  'session_key',
  'code2session',
  'jscode2session',
]

function isUnavailableTechnicalError(trimmed: string, lower: string): boolean {
  return lower.includes('appsecret') || lower.includes('500') || trimmed.includes('未配置')
}

function isVerifyTechnicalError(lower: string): boolean {
  return VERIFY_TECH_KEYWORDS.some((keyword) => lower.includes(keyword))
}

function classifyTechnicalWechatError(trimmed: string): string {
  const lower = trimmed.toLowerCase()
  if (isUnavailableTechnicalError(trimmed, lower)) {
    return WECHAT_AUTH_UNAVAILABLE_ERROR
  }
  if (isVerifyTechnicalError(lower)) {
    return WECHAT_AUTH_VERIFY_ERROR
  }
  return WECHAT_AUTH_DEFAULT_ERROR
}

export function sanitizeWechatAuthError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const trimmed = raw.trim()
  if (!trimmed || TRANSPORT_DEFAULT_MESSAGES.has(trimmed)) {
    return WECHAT_AUTH_DEFAULT_ERROR
  }
  if (TRANSPORT_UNAVAILABLE_MESSAGES.has(trimmed)) {
    return WECHAT_AUTH_UNAVAILABLE_ERROR
  }
  if (TECHNICAL_AUTH_TERM_PATTERN.test(trimmed)) {
    return classifyTechnicalWechatError(trimmed)
  }
  return trimmed
}

export function sanitizeWechatProfileSetupError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const trimmed = raw.trim()
  if (!trimmed || TECHNICAL_AUTH_TERM_PATTERN.test(trimmed)) {
    return WECHAT_PROFILE_SETUP_DEFAULT_ERROR
  }
  return trimmed
}

/**
 * 在微信小程序端触发 wx.login / uni.login 获取一次性临时登录凭证 code；
 * 仅由用户主动点击微信快捷登录按钮调用。
 */
export function requestWechatLoginCode(): Promise<WechatLoginCodeResult> {
  // #ifdef MP-WEIXIN
  if (typeof uni.login === 'function') {
    return new Promise<WechatLoginCodeResult>((resolve) => {
      try {
        uni.login({
          provider: 'weixin',
          success: (res) => {
            const code = typeof res?.code === 'string' ? res.code.trim() : ''
            if (code.length > 0) {
              resolve({ status: 'ok', code })
              return
            }
            resolve({ status: 'error', message: WECHAT_AUTH_CODE_ERROR })
          },
          fail: (err) => {
            const errMsg = typeof err?.errMsg === 'string' ? err.errMsg : ''
            if (isWechatLoginCancelMessage(errMsg)) {
              resolve({ status: 'cancelled' })
              return
            }
            resolve({ status: 'error', message: WECHAT_AUTH_CODE_ERROR })
          },
        })
      } catch {
        resolve({ status: 'error', message: WECHAT_AUTH_CODE_ERROR })
      }
    })
  }
  // #endif

  return Promise.resolve({
    status: 'error',
    message: WECHAT_AUTH_UNAVAILABLE_ERROR,
  })
}

/**
 * 提交临时登录凭证 code 至小程序专属登录接口，交换本站 JWT 与用户信息。
 */
export function miniappWechatLogin(code: string, config?: RequestConfig): Promise<LoginUser> {
  const payload: WeChatMiniappLoginDTO = {
    code: code.trim(),
  }
  return post<LoginUser, WeChatMiniappLoginDTO>('/oauth/miniapp/login', payload, {
    silentError: true,
    ...config,
  })
}
