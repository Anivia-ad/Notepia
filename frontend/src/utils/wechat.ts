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
  updateAppMessageShareData(options: {
    title: string
    desc: string
    link: string
    imgUrl: string
    success?: () => void
  }): void
  updateTimelineShareData(options: {
    title: string
    desc: string
    link: string
    imgUrl: string
    success?: () => void
  }): void
}

declare global {
  interface Window {
    wx?: WeChatSdk
  }
}

let wxScriptLoaded = false

function loadWxScript(): Promise<void> {
  if (wxScriptLoaded || (typeof window !== 'undefined' && window.wx)) {
    wxScriptLoaded = true
    return Promise.resolve()
  }

  return new Promise<void>((resolve, reject) => {
    if (typeof document === 'undefined') {
      resolve()
      return
    }

    const existing = document.getElementById('wechat-jssdk')
    if (existing) {
      wxScriptLoaded = true
      resolve()
      return
    }

    const script = document.createElement('script')
    script.id = 'wechat-jssdk'
    script.src = 'https://res.wx.qq.com/open/js/jweixin-1.6.0.js'
    script.onload = () => {
      wxScriptLoaded = true
      resolve()
    }
    script.onerror = (err) => reject(err)
    document.head.appendChild(script)
  })
}

export function isWeChatBrowser(): boolean {
  return typeof navigator !== 'undefined' && /MicroMessenger/i.test(navigator.userAgent)
}

export async function initWeChatShare(options?: ShareOptions): Promise<void> {
  if (!isWeChatBrowser() || typeof window === 'undefined') {
    return
  }

  try {
    await loadWxScript()

    const wx = window.wx
    if (!wx) {
      return
    }

    // 微信要求参与签名的 url 必须是当前页的完整地址（去除 # 后的 hash 部分）
    const rawUrl = window.location.href.split('#')[0]
    const signUrl: string = rawUrl && rawUrl.length > 0 ? rawUrl : window.location.href
    const config = await get<WxJsSdkConfig>('/wechat/jssdk/config', {
      params: { url: signUrl },
      silentError: true,
    })

    if (!config) {
      return
    }

    // 注入权限验证配置（debug: true 会在配置成功后由微信客户端主动弹窗 config:ok）
    wx.config({
      debug: true,
      appId: config.appId,
      timestamp: config.timestamp,
      nonceStr: config.nonceStr,
      signature: config.signature,
      jsApiList: ['updateAppMessageShareData', 'updateTimelineShareData'],
    })

    const shareData = {
      title: options?.title || 'NotePia 校园笔记精选',
      desc: options?.desc || '发现与分享同学的高质量 Markdown 学习笔记与思维导图！',
      link: options?.link ? options.link : signUrl,
      imgUrl: options?.imgUrl || `${window.location.origin}/logo.svg`,
      success: () => {
        console.log('微信分享内容注册成功')
      },
    }

    wx.ready(() => {
      wx.updateAppMessageShareData(shareData)
      wx.updateTimelineShareData(shareData)
    })

    wx.error((err: unknown) => {
      console.warn('微信 JSSDK 配置错误:', err)
    })
  } catch (err: unknown) {
    console.warn('初始化微信 JSSDK 分享失败:', err)
  }
}
