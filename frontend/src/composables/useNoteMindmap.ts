import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { requestNoteMindmap } from '@/api/ai'

export type MindmapStatus = 'idle' | 'loading' | 'success' | 'failed'

interface UseNoteMindmapOptions {
  enabled?: MaybeRefOrGetter<boolean>
  onRequireLogin?: () => void
}

const CACHE_PREFIX = 'notepia:mindmap:'
const CACHE_VERSION = 1

interface CachedMindmap {
  v: number
  markdown: string
}

function cacheKey(noteId: number) {
  return `${CACHE_PREFIX}${noteId}`
}

function loadCachedMarkdown(noteId: number): string | null {
  if (typeof window === 'undefined' || !noteId) {
    return null
  }
  try {
    const raw = window.localStorage.getItem(cacheKey(noteId))
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as Partial<CachedMindmap>
    if (parsed?.v !== CACHE_VERSION || typeof parsed.markdown !== 'string') {
      return null
    }
    return parsed.markdown
  } catch {
    return null
  }
}

function saveCachedMarkdown(noteId: number, markdown: string) {
  if (typeof window === 'undefined' || !noteId) {
    return
  }
  try {
    const payload: CachedMindmap = { v: CACHE_VERSION, markdown }
    window.localStorage.setItem(cacheKey(noteId), JSON.stringify(payload))
  } catch {
    // ignore quota / serialization errors
  }
}

function clearCachedMarkdown(noteId: number) {
  if (typeof window === 'undefined' || !noteId) {
    return
  }
  try {
    window.localStorage.removeItem(cacheKey(noteId))
  } catch {
    // ignore
  }
}

export function useNoteMindmap(
  noteIdSource: MaybeRefOrGetter<number>,
  options: UseNoteMindmapOptions = {},
) {
  const noteId = computed(() => toValue(noteIdSource))
  const enabled = computed(() => {
    if (options.enabled === undefined) {
      return true
    }
    return toValue(options.enabled)
  })

  const status = ref<MindmapStatus>('idle')
  const markdown = ref('')
  const errorMessage = ref('')

  let requestSeq = 0

  const isLoading = computed(() => status.value === 'loading')
  const hasResult = computed(() => status.value === 'success' && markdown.value.length > 0)

  function resetState() {
    status.value = 'idle'
    markdown.value = ''
    errorMessage.value = ''
  }

  function markRenderError(message: string) {
    status.value = 'failed'
    errorMessage.value = message
    if (noteId.value) {
      clearCachedMarkdown(noteId.value)
    }
  }

  async function generate() {
    if (!enabled.value) {
      options.onRequireLogin?.()
      return
    }

    if (!noteId.value || Number.isNaN(noteId.value)) {
      markRenderError('当前笔记上下文无效，无法生成思维导图')
      return
    }

    const currentNoteId = noteId.value
    const currentSeq = ++requestSeq

    status.value = 'loading'
    errorMessage.value = ''

    try {
      const result = await requestNoteMindmap(currentNoteId)

      if (currentSeq !== requestSeq || currentNoteId !== noteId.value) {
        return
      }

      if (!result?.markdown) {
        status.value = 'failed'
        errorMessage.value = '思维导图返回为空，请稍后重试'
        return
      }

      markdown.value = result.markdown
      status.value = 'success'
      saveCachedMarkdown(currentNoteId, result.markdown)
    } catch (error) {
      if (currentSeq !== requestSeq || currentNoteId !== noteId.value) {
        return
      }

      status.value = 'failed'
      errorMessage.value = extractErrorMessage(error)
    }
  }

  watch(
    [noteId, enabled],
    ([nextNoteId, nextEnabled]) => {
      requestSeq += 1
      if (!nextNoteId || !nextEnabled) {
        resetState()
        return
      }
      const cached = loadCachedMarkdown(nextNoteId)
      if (cached) {
        markdown.value = cached
        status.value = 'success'
        errorMessage.value = ''
        return
      }
      resetState()
    },
    { immediate: true },
  )

  return {
    state: {
      status,
      markdown,
      errorMessage,
      isLoading,
      hasResult,
    },
    actions: {
      generate,
      markRenderError,
    },
  }
}

function extractErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const maybeAxios = error as { response?: { data?: { message?: string } } }
    const backendMessage = maybeAxios.response?.data?.message
    if (typeof backendMessage === 'string' && backendMessage.length > 0) {
      return backendMessage
    }
  }
  return '思维导图生成失败，请稍后重试'
}
