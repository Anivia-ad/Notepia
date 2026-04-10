import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), vueDevTools()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    open: true, // 自动在浏览器打开 http://localhost:5173
    proxy: {
      '/api': {
        target: 'http://localhost:8080', // 目标服务器地址
        secure: false, // 如果是https接口，需要配置这个参数
        changeOrigin: true, // 是否改变请求头中的origin字段
        rewrite: (path) => path.replace(/^\/api/, ''), // 重写路径，将/api替换为空
      },
    },
  },
})
