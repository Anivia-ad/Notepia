import { computed, onScopeDispose, ref, watch } from 'vue'
import { defineStore } from 'pinia'

export type ThemeMode = 'light' | 'dark'
export type ChineseMode = 'simplified' | 'traditional'

const THEME_STORAGE_KEY = 'notepia:theme'
const CHINESE_MODE_STORAGE_KEY = 'notepia:chinese-mode'

function readStoredThemeOverride(): ThemeMode | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null
    }
    const raw = localStorage.getItem(THEME_STORAGE_KEY)
    return raw === 'dark' || raw === 'light' ? raw : null
  } catch {
    return null
  }
}

function writeStoredThemeOverride(mode: ThemeMode | null) {
  try {
    if (typeof localStorage === 'undefined') {
      return
    }
    if (mode === null) {
      localStorage.removeItem(THEME_STORAGE_KEY)
    } else {
      localStorage.setItem(THEME_STORAGE_KEY, mode)
    }
  } catch {
    // 忽略受限环境下的持久化异常
  }
}

function getSystemPrefersDark(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

function getStoredChineseMode(): ChineseMode {
  try {
    if (typeof localStorage === 'undefined') {
      return 'simplified'
    }
    return localStorage.getItem(CHINESE_MODE_STORAGE_KEY) === 'traditional'
      ? 'traditional'
      : 'simplified'
  } catch {
    return 'simplified'
  }
}

function persistChineseMode(mode: ChineseMode) {
  try {
    if (typeof localStorage === 'undefined') {
      return
    }
    localStorage.setItem(CHINESE_MODE_STORAGE_KEY, mode)
  } catch {
    // 忽略受限环境下的持久化异常
  }
}

function syncColorSchemeMeta(override: ThemeMode | null) {
  if (typeof document === 'undefined') {
    return
  }
  const meta = document.querySelector('meta[name="color-scheme"]')
  if (meta) {
    meta.setAttribute('content', override ?? 'light dark')
  }
}

export const useUiPreferencesStore = defineStore('uiPreferences', () => {
  const storedThemeOverride = ref<ThemeMode | null>(readStoredThemeOverride())
  const systemPrefersDark = ref<boolean>(getSystemPrefersDark())
  const chineseMode = ref<ChineseMode>(getStoredChineseMode())

  const theme = computed<ThemeMode>({
    get: () => storedThemeOverride.value ?? (systemPrefersDark.value ? 'dark' : 'light'),
    set: (next) => {
      const systemScheme: ThemeMode = systemPrefersDark.value ? 'dark' : 'light'
      if (next === systemScheme) {
        storedThemeOverride.value = null
        writeStoredThemeOverride(null)
      } else {
        storedThemeOverride.value = next
        writeStoredThemeOverride(next)
      }
    },
  })

  const isDark = computed(() => theme.value === 'dark')
  const markdownTheme = computed(() => theme.value)
  const markdownPreviewTheme = computed(() => (isDark.value ? 'vuepress' : 'github'))
  const markdownCodeTheme = computed(() => (isDark.value ? 'atom' : 'github'))

  function toggleTheme() {
    const target: ThemeMode = isDark.value ? 'light' : 'dark'
    const systemScheme: ThemeMode = systemPrefersDark.value ? 'dark' : 'light'

    if (target === systemScheme) {
      storedThemeOverride.value = null
      writeStoredThemeOverride(null)
    } else {
      storedThemeOverride.value = target
      writeStoredThemeOverride(target)
    }
  }

  function toggleChineseMode() {
    chineseMode.value = chineseMode.value === 'simplified' ? 'traditional' : 'simplified'
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleMediaChange = (event: MediaQueryListEvent) => {
      systemPrefersDark.value = event.matches
    }

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleMediaChange)
      onScopeDispose(() => {
        mediaQuery.removeEventListener('change', handleMediaChange)
      })
    }
  }

  if (typeof window !== 'undefined') {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === THEME_STORAGE_KEY) {
        storedThemeOverride.value = readStoredThemeOverride()
      }
      if (event.key === null || event.key === CHINESE_MODE_STORAGE_KEY) {
        chineseMode.value = getStoredChineseMode()
      }
    }
    window.addEventListener('storage', handleStorage)
    onScopeDispose(() => {
      window.removeEventListener('storage', handleStorage)
    })
  }

  watch(
    [theme, storedThemeOverride],
    ([mode, override]) => {
      if (typeof document === 'undefined') {
        return
      }

      document.documentElement.dataset.theme = mode
      document.documentElement.classList.toggle('dark', mode === 'dark')
      syncColorSchemeMeta(override)
    },
    { immediate: true },
  )

  watch(
    chineseMode,
    (mode) => {
      persistChineseMode(mode)

      if (typeof document === 'undefined') {
        return
      }

      document.documentElement.lang = mode === 'traditional' ? 'zh-Hant' : 'zh-CN'
    },
    { immediate: true },
  )

  return {
    chineseMode,
    isDark,
    markdownCodeTheme,
    markdownPreviewTheme,
    markdownTheme,
    theme,
    toggleChineseMode,
    toggleTheme,
  }
})
