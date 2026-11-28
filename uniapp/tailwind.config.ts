import path from 'node:path'
import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    path.resolve(__dirname, 'index.html'),
    path.resolve(__dirname, 'src/**/*.{vue,ts,tsx}'),
    `!${path.resolve(__dirname, 'src/subpackages/note/components/mp-html/**').replace(/\\/g, '/')}`,
    `!${path.resolve(__dirname, 'src/subpackages/user/vendor/**').replace(/\\/g, '/')}`,
  ],
  darkMode: 'class',
  corePlugins: {
    preflight: false,
    space: false,
    divideWidth: false,
    divideColor: false,
    divideStyle: false,
    divideOpacity: false,
  },
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      canvas: 'var(--color-canvas)',
      surface: 'var(--color-surface)',
      'surface-sand': 'var(--color-surface-sand)',
      'surface-pure': 'var(--color-surface-pure)',
      brand: 'var(--color-brand)',
      'brand-soft': 'var(--color-brand-soft)',
      'brand-tint': 'var(--color-brand-tint)',
      ink: 'var(--color-ink)',
      'ink-charcoal': 'var(--color-ink-charcoal)',
      muted: 'var(--color-muted)',
      subtle: 'var(--color-subtle)',
      line: 'var(--color-border)',
      'line-warm': 'var(--color-border-warm)',
      warm: 'var(--color-ring-warm)',
      danger: 'var(--color-danger)',
      focus: 'var(--color-focus)',
      scrim: 'var(--color-scrim)',
    },
    extend: {
      boxShadow: {
        whisper: 'var(--shadow-whisper)',
      },
    },
  },
  plugins: [],
}

export default config
