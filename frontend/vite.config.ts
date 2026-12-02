import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
const apiProxy = {
  '/api': {
    target: 'http://localhost:8080', // 目标服务器地址
    secure: false, // 如果是https接口，需要配置这个参数
    changeOrigin: true, // 是否改变请求头中的origin字段
  },
}

export default defineConfig({
  plugins: [vue(), vueJsx(), vueDevTools()],
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return
          }

          if (id.includes('md-editor-v3')) {
            return 'markdown-editor'
          }

          if (id.includes('@codemirror/')) {
            const packageName = id.split('@codemirror/')[1]?.split('/')[0]
            return packageName ? `codemirror-${packageName}` : 'codemirror'
          }

          if (id.includes('@lezer/')) {
            const packageName = id.split('@lezer/')[1]?.split('/')[0]
            return packageName ? `lezer-${packageName}` : 'lezer'
          }

          if (id.includes('highlight.js')) {
            return 'highlight'
          }

          if (id.includes('lodash-es')) {
            return 'lodash'
          }

          if (id.includes('axios')) {
            return 'http-client'
          }

          if (id.includes('element-plus') || id.includes('@element-plus')) {
            return 'element-plus'
          }

          if (id.includes('echarts') || id.includes('zrender')) {
            return 'charts'
          }

          if (id.includes('vue') || id.includes('pinia') || id.includes('vue-router')) {
            return 'vue-vendor'
          }

          return 'vendor'
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    open: true, // 自动在浏览器打开 http://localhost:5173
    proxy: apiProxy,
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: apiProxy,
  },
})
