import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'

export type ThemeMode = 'light' | 'dark'
export type ChineseMode = 'simplified' | 'traditional'

const THEME_STORAGE_KEY = 'notepia:theme'
const CHINESE_MODE_STORAGE_KEY = 'notepia:chinese-mode'

function getStoredTheme(): ThemeMode {
  if (typeof localStorage === 'undefined') {
    return 'light'
  }

  return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light'
}

function getStoredChineseMode(): ChineseMode {
  if (typeof localStorage === 'undefined') {
    return 'simplified'
  }

  return localStorage.getItem(CHINESE_MODE_STORAGE_KEY) === 'traditional'
    ? 'traditional'
    : 'simplified'
}

function persistPreference(key: string, value: string) {
  if (typeof localStorage === 'undefined') {
    return
  }

  localStorage.setItem(key, value)
}

export const useUiPreferencesStore = defineStore('uiPreferences', () => {
  const theme = ref<ThemeMode>(getStoredTheme())
  const chineseMode = ref<ChineseMode>(getStoredChineseMode())

  const isDark = computed(() => theme.value === 'dark')
  const markdownTheme = computed(() => theme.value)
  const markdownPreviewTheme = computed(() => (isDark.value ? 'vuepress' : 'github'))
  const markdownCodeTheme = computed(() => (isDark.value ? 'atom' : 'github'))

  function toggleTheme() {
    theme.value = isDark.value ? 'light' : 'dark'
  }

  function toggleChineseMode() {
    chineseMode.value = chineseMode.value === 'simplified' ? 'traditional' : 'simplified'
  }

  watch(
    theme,
    (mode) => {
      persistPreference(THEME_STORAGE_KEY, mode)

      if (typeof document === 'undefined') {
        return
      }

      document.documentElement.dataset.theme = mode
      document.documentElement.classList.toggle('dark', mode === 'dark')
    },
    { immediate: true },
  )

  watch(
    chineseMode,
    (mode) => {
      persistPreference(CHINESE_MODE_STORAGE_KEY, mode)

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
