import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { requestNoteMindmap } from '@/api/ai'

export type MindmapStatus = 'idle' | 'loading' | 'success' | 'failed'

interface UseNoteMindmapOptions {
  enabled?: MaybeRefOrGetter<boolean>
  onRequireLogin?: () => void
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
