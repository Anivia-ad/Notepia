import { computed, onBeforeUnmount, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  createAiChatSession,
  deleteAiChatSession,
  listAiChatMessages,
  listAiChatSessions,
  streamAiChat,
  StreamAiChatError,
} from '@/api/ai'
import type { AiChatMessage, AiChatSession } from '@/types/ai'
import { extractErrorMessage } from '@/utils/request'

export interface LocalAiChatMessage extends AiChatMessage {
  pending?: boolean
}

interface UseNoteAiChatOptions {
  enabled?: MaybeRefOrGetter<boolean>
  onRequireLogin?: () => void
}

export function useNoteAiChat(
  noteIdSource: MaybeRefOrGetter<number>,
  options: UseNoteAiChatOptions = {},
) {
  const noteId = computed(() => toValue(noteIdSource))
  const enabled = computed(() => {
    if (options.enabled === undefined) {
      return true
    }

    return toValue(options.enabled)
  })

  const sessions = ref<AiChatSession[]>([])
  const messages = ref<LocalAiChatMessage[]>([])
  const activeSessionId = ref<number>()
  const loadingSessions = ref(false)
  const loadingMessages = ref(false)
  const streaming = ref(false)
  const draftQuestion = ref('')
  const errorMessage = ref('')

  const activeSession = computed(() =>
    sessions.value.find((session) => session.id === activeSessionId.value),
  )

  let abortController: AbortController | undefined
  let sessionsRequestId = 0
  let messagesRequestId = 0
  let streamRequestId = 0

  function resetState() {
    sessions.value = []
    messages.value = []
    activeSessionId.value = undefined
    loadingSessions.value = false
    loadingMessages.value = false
    streaming.value = false
    draftQuestion.value = ''
    errorMessage.value = ''
  }

  function invalidateLoads() {
    sessionsRequestId += 1
    messagesRequestId += 1
  }

  function abortStreaming() {
    streamRequestId += 1
    abortController?.abort()
    abortController = undefined
    streaming.value = false
  }

  function ensureEnabled() {
    if (enabled.value) {
      return true
    }

    options.onRequireLogin?.()
    return false
  }

  function updateDraftQuestion(value: string) {
    draftQuestion.value = value
  }

  async function loadSessions(selectFirst = false) {
    if (!enabled.value || !noteId.value) {
      resetState()
      return
    }

    const requestId = ++sessionsRequestId
    const currentNoteId = noteId.value
    loadingSessions.value = true
    errorMessage.value = ''

    try {
      const nextSessions = await listAiChatSessions(currentNoteId)

      if (!isLatestSessionsRequest(requestId, currentNoteId)) {
        return
      }

      sessions.value = nextSessions

      const hasActiveSession = nextSessions.some((session) => session.id === activeSessionId.value)
      if (selectFirst || !activeSessionId.value || !hasActiveSession) {
        activeSessionId.value = nextSessions[0]?.id
      }

      if (activeSessionId.value) {
        await loadMessages(activeSessionId.value)
      } else {
        messages.value = []
      }
    } catch (loadError) {
      if (!isLatestSessionsRequest(requestId, currentNoteId)) {
        return
      }

      errorMessage.value = extractErrorMessage(loadError)
    } finally {
      if (isLatestSessionsRequest(requestId, currentNoteId)) {
        loadingSessions.value = false
      }
    }
  }

  async function loadMessages(sessionId: number) {
    if (!enabled.value || !noteId.value) {
      messages.value = []
      loadingMessages.value = false
      return
    }

    const requestId = ++messagesRequestId
    const currentNoteId = noteId.value
    loadingMessages.value = true
    errorMessage.value = ''

    try {
      const nextMessages = await listAiChatMessages(currentNoteId, sessionId)

      if (!isLatestMessagesRequest(requestId, currentNoteId, sessionId)) {
        return
      }

      messages.value = nextMessages
    } catch (loadError) {
      if (!isLatestMessagesRequest(requestId, currentNoteId, sessionId)) {
        return
      }

      messages.value = []
      errorMessage.value = extractErrorMessage(loadError)
    } finally {
      if (isLatestMessagesRequest(requestId, currentNoteId, sessionId)) {
        loadingMessages.value = false
      }
    }
  }

  async function createSession() {
    if (!ensureEnabled() || !noteId.value) {
      return
    }

    const currentNoteId = noteId.value

    try {
      const session = await createAiChatSession(currentNoteId)

      if (currentNoteId !== noteId.value || !enabled.value) {
        return
      }

      sessions.value = [session, ...sessions.value.filter((item) => item.id !== session.id)]
      activeSessionId.value = session.id
      messages.value = []
      errorMessage.value = ''
    } catch {
      // 请求层会展示错误。
    }
  }

  async function selectSession(sessionId: number) {
    if (streaming.value || activeSessionId.value === sessionId) {
      return
    }

    activeSessionId.value = sessionId
    await loadMessages(sessionId)
  }

  async function deleteSession(session: AiChatSession) {
    if (streaming.value || !noteId.value) {
      return
    }

    try {
      await ElMessageBox.confirm('删除后将清空该会话的全部历史消息。', '删除AI会话', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning',
      })

      const currentNoteId = noteId.value
      await deleteAiChatSession(currentNoteId, session.id)

      if (currentNoteId !== noteId.value || !enabled.value) {
        return
      }

      sessions.value = sessions.value.filter((item) => item.id !== session.id)

      if (activeSessionId.value === session.id) {
        activeSessionId.value = sessions.value[0]?.id

        if (activeSessionId.value) {
          await loadMessages(activeSessionId.value)
        } else {
          messages.value = []
        }
      }

      ElMessage.success('AI会话已删除')
    } catch {
      // 用户取消或请求层已提示错误。
    }
  }

  async function sendQuestion() {
    if (streaming.value) {
      return
    }

    const question = draftQuestion.value.trim()

    if (!ensureEnabled() || !noteId.value) {
      return
    }

    if (!question) {
      ElMessage.warning('请输入问题')
      return
    }

    if (question.length > 1000) {
      ElMessage.warning('问题不能超过1000个字符')
      return
    }

    const currentNoteId = noteId.value
    const currentStreamId = ++streamRequestId

    streaming.value = true
    errorMessage.value = ''

    try {
      const sessionId = await ensureActiveSession(currentNoteId)

      if (!isActiveStream(currentStreamId, currentNoteId)) {
        return
      }

      draftQuestion.value = ''

      const now = new Date().toISOString()
      messages.value.push({
        id: Date.now() * -1,
        sessionId,
        role: 'user',
        content: question,
        status: 'success',
        createTime: now,
        pending: true,
      })

      let assistantMessageId = Date.now() * -1 - 1
      const assistantMessage: LocalAiChatMessage = {
        id: assistantMessageId,
        sessionId,
        role: 'assistant',
        content: '',
        status: 'success',
        createTime: now,
        pending: true,
      }
      messages.value.push(assistantMessage)

      abortController = new AbortController()

      await streamAiChat(
        currentNoteId,
        sessionId,
        { question },
        {
          signal: abortController.signal,
          onChunk(chunk) {
            if (!isActiveStream(currentStreamId, currentNoteId)) {
              return
            }

            updateMessage(assistantMessageId, (message) => ({
              ...message,
              content: message.content + chunk,
            }))
          },
          onDone(event) {
            if (!isActiveStream(currentStreamId, currentNoteId)) {
              return
            }

            const nextMessageId = event.messageId || assistantMessageId
            updateMessage(assistantMessageId, (message) => ({
              ...message,
              id: nextMessageId,
              pending: false,
            }))
            assistantMessageId = nextMessageId
          },
          onError(message) {
            if (!isActiveStream(currentStreamId, currentNoteId)) {
              return
            }

            updateMessage(assistantMessageId, (messageItem) => ({
              ...messageItem,
              content: message,
              status: 'failed',
              pending: false,
            }))
            errorMessage.value = message
          },
        },
      )

      if (!isActiveStream(currentStreamId, currentNoteId)) {
        return
      }

      messages.value = messages.value.map((message) => ({
        ...message,
        pending: false,
      }))
      await loadSessions()
    } catch (sendError) {
      if (!isActiveStream(currentStreamId, currentNoteId)) {
        return
      }

      if (isAbortError(sendError)) {
        messages.value = messages.value.filter((message) => !message.pending)
        return
      }

      const message = extractErrorMessage(sendError)
      errorMessage.value = message
      if (!(sendError instanceof StreamAiChatError && sendError.handled)) {
        ElMessage.error(message)
      }
      messages.value = messages.value.filter((messageItem) => !messageItem.pending)
    } finally {
      if (isActiveStream(currentStreamId, currentNoteId)) {
        streaming.value = false
        abortController = undefined
      }
    }
  }

  async function ensureActiveSession(currentNoteId: number) {
    if (activeSessionId.value) {
      return activeSessionId.value
    }

    const session = await createAiChatSession(currentNoteId)

    if (currentNoteId !== noteId.value || !enabled.value) {
      throw new Error('AI会话已失效，请重试')
    }

    sessions.value = [session, ...sessions.value.filter((item) => item.id !== session.id)]
    activeSessionId.value = session.id
    return session.id
  }

  function isLatestSessionsRequest(requestId: number, requestNoteId: number) {
    return requestId === sessionsRequestId && requestNoteId === noteId.value && enabled.value
  }

  function isLatestMessagesRequest(requestId: number, requestNoteId: number, sessionId: number) {
    return (
      requestId === messagesRequestId &&
      requestNoteId === noteId.value &&
      activeSessionId.value === sessionId &&
      enabled.value
    )
  }

  function isActiveStream(requestId: number, requestNoteId: number) {
    return requestId === streamRequestId && requestNoteId === noteId.value && enabled.value
  }

  function updateMessage(
    messageId: number,
    update: (message: LocalAiChatMessage) => LocalAiChatMessage,
  ) {
    const messageIndex = messages.value.findIndex((message) => message.id === messageId)

    if (messageIndex === -1) {
      return
    }

    const currentMessage = messages.value[messageIndex]
    if (!currentMessage) {
      return
    }

    messages.value[messageIndex] = update(currentMessage)
  }

  watch(
    [noteId, enabled],
    ([nextNoteId, nextEnabled]) => {
      abortStreaming()
      invalidateLoads()

      if (!nextEnabled || !nextNoteId) {
        resetState()
        return
      }

      void loadSessions(true)
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    abortStreaming()
    invalidateLoads()
  })

  return {
    state: {
      activeSession,
      activeSessionId,
      draftQuestion,
      errorMessage,
      loadingMessages,
      loadingSessions,
      messages,
      sessions,
      streaming,
    },
    actions: {
      createSession,
      deleteSession,
      loadMessages,
      loadSessions,
      selectSession,
      sendQuestion,
      updateDraftQuestion,
    },
  }
}

function isAbortError(error: unknown) {
  return error instanceof DOMException
    ? error.name === 'AbortError'
    : error instanceof Error && error.name === 'AbortError'
}
