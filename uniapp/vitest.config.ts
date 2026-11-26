import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  envDir: path.resolve(__dirname, 'src/test'),
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.{spec,test}.ts'],
    clearMocks: true,
    reporters: 'default',
  },
})
