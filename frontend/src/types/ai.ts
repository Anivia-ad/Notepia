export interface AiChatSession {
  id: number
  noteId: number
  title: string
  messageCount: number
  lastMessageAt?: string
  createTime: string
  updateTime: string
}

export type AiChatRole = 'user' | 'assistant'
export type AiChatStatus = 'success' | 'failed'

export interface AiChatMessage {
  id: number
  sessionId: number
  role: AiChatRole
  content: string
  status: AiChatStatus
  createTime: string
}

export interface AiChatRequest {
  question: string
}

export interface AiChatDoneEvent {
  messageId: number
}

export interface MindmapResponse {
  markdown: string
}
