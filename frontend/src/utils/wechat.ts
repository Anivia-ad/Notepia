import { get } from '@/utils/request'

export interface WxJsSdkConfig {
  appId: string
  nonceStr: string
  timestamp: number
  url: string
  signature: string
}

export interface ShareOptions {
  title?: string
  desc?: string
  link?: string
  imgUrl?: string
}

interface SharePayload {
  title: string
  desc: string
  link: string
  imgUrl: string
  success?: () => void
}

export interface WeChatSdk {
  config(options: {
    debug?: boolean
    appId: string
    timestamp: number
    nonceStr: string
    signature: string
    jsApiList: string[]
  }): void
  ready(callback: () => void): void
  error(callback: (err: unknown) => void): void
  updateAppMessageShareData(options: SharePayload): void
  updateTimelineShareData(options: SharePayload): void
}

declare global {
  interface Window {
    wx?: WeChatSdk
  }
}

const DEFAULT_SHARE_TITLE = 'NotePia 校园笔记精选'
const DEFAULT_SHARE_DESC = '发现与分享同学的高质量 Markdown 学习笔记与思维导图！'
const DEFAULT_SHARE_MAX_LENGTH = 60

let wxScriptPromise: Promise<void> | null = null
let cachedLandingUrl = ''
let shareRequestVersion = 0
let configuredSignUrl = ''
let wxConfigReady = false

if (typeof window !== 'undefined') {
  captureWeChatLandingUrl(window.location.href)
}

export function stripUrlHash(url: string): string {
  const hashIndex = url.indexOf('#')
  return hashIndex >= 0 ? url.slice(0, hashIndex) : url
}

export function isWeChatDebugEnabled(rawFlag: string | undefined = import.meta.env.VITE_WECHAT_JSSDK_DEBUG): boolean {
  return typeof rawFlag === 'string' && rawFlag.trim().toLowerCase() === 'true'
}

export function isWeChatBrowser(userAgent?: string): boolean {
  if (typeof userAgent === 'string') {
    return /MicroMessenger/i.test(userAgent)
  }
  return typeof navigator !== 'undefined' && /MicroMessenger/i.test(navigator.userAgent)
}

export function shouldShowWeChatQuickLogin(
  isLoggedIn: boolean,
  inWeChat = isWeChatBrowser(),
): boolean {
  return inWeChat && !isLoggedIn
}

export function shouldExposeAdminEntry(inWeChat = isWeChatBrowser()): boolean {
  return !inWeChat
}

export function syncWeChatDocumentClass(inWeChat = isWeChatBrowser()): boolean {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('is-wechat-h5', inWeChat)
    if (inWeChat) {
      document.documentElement.dataset.wechatH5 = 'true'
    } else {
      delete document.documentElement.dataset.wechatH5
    }
  }
  return inWeChat
}

export function isIosWeChatUserAgent(userAgent: string): boolean {
  return /\b(iPhone|iPad|iPod)\b/i.test(userAgent)
}

export function captureWeChatLandingUrl(url?: string): string {
  const raw = url ?? (typeof window !== 'undefined' ? window.location.href : '')
  const clean = stripUrlHash(raw)
  if (!cachedLandingUrl && clean) {
    cachedLandingUrl = clean
  }
  return cachedLandingUrl
}

export function resolveWeChatSignUrl(
  currentUrl: string,
  landingUrl: string,
  userAgent: string,
): string {
  const cleanCurrent = stripUrlHash(currentUrl)
  if (isIosWeChatUserAgent(userAgent)) {
    const cleanLanding = stripUrlHash(landingUrl)
    return cleanLanding || cleanCurrent
  }
  return cleanCurrent
}

export function sanitizeShareDescription(
  rawContent?: string | null,
  maxLength = DEFAULT_SHARE_MAX_LENGTH,
  fallback = DEFAULT_SHARE_DESC,
): string {
  if (!rawContent || !rawContent.trim()) {
    return fallback
  }

  const stripped = rawContent
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^\s{0,3}(?:#{1,6}|>+|\*|\+|-|\d+\.)\s+/gm, ' ')
    .replace(/[*_~]+/g, '')
    .replace(/\|+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!stripped) {
    return fallback
  }

  if (stripped.length <= maxLength) {
    return stripped
  }

  return `${stripped.slice(0, maxLength).trimEnd()}...`
}

export function beginWeChatShareNavigation(): void {
  shareRequestVersion += 1
}

export function resetWeChatShareState(): void {
  wxScriptPromise = null
  cachedLandingUrl = ''
  shareRequestVersion = 0
  configuredSignUrl = ''
  wxConfigReady = false
}

function loadWxScript(): Promise<void> {
  if (typeof window !== 'undefined' && window.wx) {
    return Promise.resolve()
  }
  if (wxScriptPromise) {
    return wxScriptPromise
  }
  if (typeof document === 'undefined') {
    return Promise.resolve()
  }

  const existing = document.getElementById('wechat-jssdk')
  if (existing) {
    return Promise.resolve()
  }

  wxScriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.id = 'wechat-jssdk'
    script.src = 'https://res.wx.qq.com/open/js/jweixin-1.6.0.js'
    script.onload = () => resolve()
    script.onerror = (err) => {
      wxScriptPromise = null
      reject(err)
    }
    document.head.appendChild(script)
  })

  return wxScriptPromise
}

function buildSharePayload(currentUrl: string, options?: ShareOptions): SharePayload {
  return {
    title: options?.title?.trim() || DEFAULT_SHARE_TITLE,
    desc: sanitizeShareDescription(options?.desc, DEFAULT_SHARE_MAX_LENGTH, DEFAULT_SHARE_DESC),
    link: stripUrlHash(options?.link || currentUrl),
    imgUrl: options?.imgUrl || `${window.location.origin}/logo.svg`,
  }
}

function applyShareData(wx: WeChatSdk, shareData: SharePayload): void {
  wx.updateAppMessageShareData(shareData)
  wx.updateTimelineShareData(shareData)
}

function resolveShareUrls(): { currentUrl: string; signUrl: string } {
  const currentUrl = stripUrlHash(window.location.href)
  const landingUrl = captureWeChatLandingUrl(currentUrl)
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  return {
    currentUrl,
    signUrl: resolveWeChatSignUrl(currentUrl, landingUrl, userAgent),
  }
}

function registerReadyAndErrorHandlers(
  wx: WeChatSdk,
  signUrl: string,
  requestVersion: number,
  shareData: SharePayload,
): void {
  wx.ready(() => {
    if (requestVersion !== shareRequestVersion) {
      return
    }
    wxConfigReady = true
    configuredSignUrl = signUrl
    applyShareData(wx, shareData)
  })

  wx.error((err: unknown) => {
    wxConfigReady = false
    configuredSignUrl = ''
    console.warn('微信 JSSDK 配置错误:', err)
  })
}

async function configureAndApplyShare(
  wx: WeChatSdk,
  signUrl: string,
  requestVersion: number,
  shareData: SharePayload,
): Promise<void> {
  if (wxConfigReady && configuredSignUrl === signUrl) {
    applyShareData(wx, shareData)
    return
  }

  const config = await get<WxJsSdkConfig>('/wechat/jssdk/config', {
    params: { url: signUrl },
    silentError: true,
  })
  if (!config || requestVersion !== shareRequestVersion) {
    return
  }

  registerReadyAndErrorHandlers(wx, signUrl, requestVersion, shareData)
  wx.config({
    debug: isWeChatDebugEnabled(),
    appId: config.appId,
    timestamp: config.timestamp,
    nonceStr: config.nonceStr,
    signature: config.signature,
    jsApiList: ['updateAppMessageShareData', 'updateTimelineShareData'],
  })
}

export async function initWeChatShare(options?: ShareOptions): Promise<void> {
  if (!isWeChatBrowser() || typeof window === 'undefined') {
    return
  }

  const requestVersion = ++shareRequestVersion
  const { currentUrl, signUrl } = resolveShareUrls()
  const shareData = buildSharePayload(currentUrl, options)

  try {
    await loadWxScript()
    if (requestVersion !== shareRequestVersion || !window.wx) {
      return
    }
    await configureAndApplyShare(window.wx, signUrl, requestVersion, shareData)
  } catch (err: unknown) {
    console.warn('初始化微信 JSSDK 分享失败:', err)
  }
}
