import { globalIgnores } from 'eslint/config'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'
import skipFormatting from 'eslint-config-prettier/flat'

export default defineConfigWithVueTs(
  {
    name: 'uniapp/files-to-lint',
    files: ['**/*.{vue,ts,mts,tsx}'],
  },

  globalIgnores([
    '**/dist/**',
    '**/node_modules/**',
    '**/coverage/**',
    'src/subpackages/note/components/mp-html/**',
    'src/subpackages/user/vendor/**',
  ]),

  ...pluginVue.configs['flat/essential'],
  vueTsConfigs.recommended,

  {
    name: 'uniapp/rules',
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-ignore': true,
          'ts-expect-error': 'allow-with-description',
        },
      ],
      'vue/block-order': [
        'error',
        {
          order: ['template', 'script', 'style'],
        },
      ],
      'vue/multi-word-component-names': 'off',
      'vue/no-restricted-html-elements': [
        'error',
        {
          element: ['div', 'span', 'img', 'a', 'p'],
          message: '小程序模板请使用 uni-app 原生标签（如 view / text / image），禁止 HTML 标签',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'axios', message: '小程序端禁用 axios，请使用 src/utils/request.ts' },
            { name: 'element-plus', message: '小程序端禁用 Element Plus' },
            { name: 'md-editor-v3', message: '小程序端禁用 md-editor-v3' },
            { name: 'markmap-view', message: '小程序端禁用 markmap-view' },
            { name: 'echarts', message: '小程序端禁用完整版 echarts，请按需在分包使用 uCharts' },
          ],
        },
      ],
    },
  },

  {
    name: 'uniapp/no-browser-globals',
    files: ['src/**/*.{ts,tsx,vue}'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'window', message: '小程序端禁用 window，请使用 uni.* API' },
        { name: 'document', message: '小程序端禁用 document' },
        {
          name: 'localStorage',
          message: '小程序端禁用 localStorage，请使用 uni.getStorageSync/setStorageSync',
        },
        { name: 'sessionStorage', message: '小程序端禁用 sessionStorage' },
        { name: 'navigator', message: '小程序端禁用 navigator，请使用 uni.getSystemInfoSync' },
        { name: 'XMLHttpRequest', message: '小程序端禁用 XMLHttpRequest，请使用 uni.request' },
        { name: 'FileReader', message: '小程序端禁用浏览器 FileReader，请使用 FileSystemManager' },
        { name: 'fetch', message: '小程序端禁用 fetch，请使用 uni.request' },
        { name: 'EventSource', message: '小程序端禁用 EventSource，请使用 uni.request enableChunked' },
      ],
    },
  },

  skipFormatting,
)
