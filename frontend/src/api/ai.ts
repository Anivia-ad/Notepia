import type {
  AiChatDoneEvent,
  AiChatMessage,
  AiChatRequest,
  AiChatSession,
  MindmapResponse,
} from '@/types/ai'
import { del, get, handleAuthErrorStatus, post } from '@/utils/request'
import { useAuthStore } from '@/stores/auth'

export const createAiChatSession = (noteId: number) =>
  post<AiChatSession>(`/user/note/${noteId}/ai/sessions`)

export const listAiChatSessions = (noteId: number) =>
  get<AiChatSession[]>(`/user/note/${noteId}/ai/sessions`)

export const listAiChatMessages = (noteId: number, sessionId: number) =>
  get<AiChatMessage[]>(`/user/note/${noteId}/ai/sessions/${sessionId}/messages`)

export const deleteAiChatSession = (noteId: number, sessionId: number) =>
  del<void>(`/user/note/${noteId}/ai/sessions/${sessionId}`)

export interface StreamAiChatHandlers {
  onChunk: (chunk: string) => void
  onDone: (event: AiChatDoneEvent) => void
  onError: (message: string) => void
  signal?: AbortSignal
}

export class StreamAiChatError extends Error {
  handled: boolean

  constructor(message: string, handled = false) {
    super(message)
    this.name = 'StreamAiChatError'
    this.handled = handled
  }
}

export const requestNoteMindmap = (noteId: number) =>
  post<MindmapResponse>(`/user/note/${noteId}/ai/mindmap`, undefined, {
    // 让请求层不弹 ElMessage.error 全局提示，错误由 composable 内部以面板内 el-alert 形式展示，避免和会话区错误重复。
    silentError: true,
    // Spring AI 同步生成通常 5-30s，覆盖全局 5s 超时；上限 60s 防真正挂死。
    timeout: 60000,
  })

export async function streamAiChat(
  noteId: number,
  sessionId: number,
  data: AiChatRequest,
  handlers: StreamAiChatHandlers,
) {
  const { loginUser } = useAuthStore()
  const response = await fetch(`/api/user/note/${noteId}/ai/sessions/${sessionId}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(loginUser?.token ? { Authorization: `Bearer ${loginUser.token}` } : {}),
    },
    body: JSON.stringify(data),
    signal: handlers.signal,
  })

  if (!response.ok) {
    const message = await readErrorMessage(response)
    throw new StreamAiChatError(message, handleAuthErrorStatus(response.status))
  }

  if (!response.body) {
    throw new Error('当前浏览器不支持流式响应')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }

    buffer += decoder.decode(value, { stream: true })
    buffer = consumeSseBuffer(buffer, handlers)
  }

  buffer += decoder.decode()
  consumeSseBuffer(`${buffer}\n\n`, handlers)
}

async function readErrorMessage(response: Response) {
  try {
    const result = await response.json()
    return result?.message || 'AI请求失败'
  } catch {
    return 'AI请求失败'
  }
}

function consumeSseBuffer(buffer: string, handlers: StreamAiChatHandlers) {
  const normalizedBuffer = buffer.replace(/\r\n/g, '\n')
  const events = normalizedBuffer.split('\n\n')
  const rest = events.pop() ?? ''

  for (const rawEvent of events) {
    dispatchSseEvent(rawEvent, handlers)
  }

  return rest
}

function dispatchSseEvent(rawEvent: string, handlers: StreamAiChatHandlers) {
  const lines = rawEvent.split('\n')
  let eventName = 'message'
  const dataLines: string[] = []

  for (const line of lines) {
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim()
    }

    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart())
    }
  }

  if (!dataLines.length) {
    return
  }

  const rawData = dataLines.join('\n')

  if (eventName === 'chunk') {
    handlers.onChunk(parseJsonPayload<string>(rawData, ''))
    return
  }

  if (eventName === 'done') {
    handlers.onDone(parseJsonPayload<AiChatDoneEvent>(rawData, { messageId: 0 }))
    return
  }

  if (eventName === 'error') {
    handlers.onError(parseJsonPayload<string>(rawData, 'AI请求失败'))
  }
}

function parseJsonPayload<T>(rawData: string, fallback: T): T {
  try {
    return JSON.parse(rawData) as T
  } catch {
    return fallback
  }
}
