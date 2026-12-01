/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WECHAT_JSSDK_DEBUG?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
