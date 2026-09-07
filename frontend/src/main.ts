import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { config as mdEditorConfig } from 'md-editor-v3'

import App from './App.vue'
import router from './router'

mdEditorConfig({
  mermaidConfig(base) {
    return {
      ...base,
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'default',
    }
  },
})

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(ElementPlus, { locale: zhCn })

app.mount('#app')
