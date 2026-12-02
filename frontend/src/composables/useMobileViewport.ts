import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { ToolbarNames } from 'md-editor-v3'

const MOBILE_MEDIA_QUERY = '(max-width: 767px)'

export const MOBILE_MD_EDITOR_TOOLBARS_EXCLUDE: ToolbarNames[] = [
  'github',
  'underline',
  'strikeThrough',
  'sub',
  'sup',
  'mermaid',
  'katex',
  'prettier',
  'pageFullscreen',
  'fullscreen',
  'preview',
  'htmlPreview',
  'catalog',
]

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(MOBILE_MEDIA_QUERY).matches
  }
  return window.innerWidth <= 767
}

export function useMobileViewport() {
  const isMobile = ref(detectMobileViewport())
  let mediaQueryList: MediaQueryList | null = null

  function updateViewport(matches?: boolean) {
    isMobile.value = typeof matches === 'boolean' ? matches : detectMobileViewport()
  }

  function handleMediaChange(event: MediaQueryListEvent) {
    updateViewport(event.matches)
  }

  function handleWindowResize() {
    updateViewport()
  }

  onMounted(() => {
    updateViewport()

    if (typeof window === 'undefined') {
      return
    }

    if (typeof window.matchMedia === 'function') {
      mediaQueryList = window.matchMedia(MOBILE_MEDIA_QUERY)
      updateViewport(mediaQueryList.matches)

      if (typeof mediaQueryList.addEventListener === 'function') {
        mediaQueryList.addEventListener('change', handleMediaChange)
      } else if (typeof mediaQueryList.addListener === 'function') {
        mediaQueryList.addListener(handleMediaChange)
      }
      return
    }

    window.addEventListener('resize', handleWindowResize)
  })

  onBeforeUnmount(() => {
    if (mediaQueryList) {
      if (typeof mediaQueryList.removeEventListener === 'function') {
        mediaQueryList.removeEventListener('change', handleMediaChange)
      } else if (typeof mediaQueryList.removeListener === 'function') {
        mediaQueryList.removeListener(handleMediaChange)
      }
      mediaQueryList = null
    }

    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handleWindowResize)
    }
  })

  return {
    isMobile,
  }
}
