import path from 'node:path'
import uni from '@dcloudio/vite-plugin-uni'
import autoprefixer from 'autoprefixer'
import tailwindcss from 'tailwindcss'
import { defineConfig } from 'vite'
import { UnifiedViteWeappTailwindcssPlugin } from 'weapp-tailwindcss/vite'

export default defineConfig(() => {
  const isH5OrApp = ['h5', 'app', 'app-plus'].includes(process.env.UNI_PLATFORM ?? '')

  return {
    css: {
      postcss: {
        plugins: [
          tailwindcss({
            config: path.resolve(__dirname, 'tailwind.config.ts'),
          }),
          autoprefixer(),
        ],
      },
    },
    plugins: [
      uni(),
      UnifiedViteWeappTailwindcssPlugin({
        disabled: isH5OrApp,
        rem2rpx: true,
      }),
    ],
  }
})
