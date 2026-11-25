import path from 'node:path'
import uni from '@dcloudio/vite-plugin-uni'
import { defineConfig } from 'vite'
import { UnifiedViteWeappTailwindcssPlugin } from 'weapp-tailwindcss/vite'

export default defineConfig(async () => {
  const { default: tailwindcss } = await import('@tailwindcss/vite')
  const isH5OrApp = ['h5', 'app', 'app-plus'].includes(process.env.UNI_PLATFORM ?? '')

  return {
    plugins: [
      uni(),
      tailwindcss(),
      UnifiedViteWeappTailwindcssPlugin({
        disabled: isH5OrApp,
        rem2rpx: true,
        cssEntries: [path.resolve(__dirname, 'src/styles/tailwind.css')],
      }),
    ],
  }
})
