export type AssistantTab = 'chat' | 'mindmap'

export interface AssistantEntryMeta {
  tab: AssistantTab
  eyebrow: string
  title: string
  summary: string
  actionLabel: string
  emptyText: string
}

const ENTRY_META_MAP: Record<AssistantTab, AssistantEntryMeta> = {
  chat: {
    tab: 'chat',
    eyebrow: 'AI 对话研讨',
    title: '选一篇笔记，开启 AI 对话研讨',
    summary: '围绕当前课程笔记发起多轮提问、概念辨析与思路梳理，解答仅基于笔记正文展开。',
    actionLabel: '进入 AI 对话',
    emptyText: '暂无可用公开笔记，可先发布或浏览课程广场',
  },
  mindmap: {
    tab: 'mindmap',
    eyebrow: 'AI 思维导图',
    title: '选一篇笔记，生成交互式思维导图',
    summary: '把长篇 Markdown 学习资料一键提炼为分层知识脉络，在详情页右侧随时缩放查看。',
    actionLabel: '查看思维导图',
    emptyText: '暂无可用公开笔记，可先发布或浏览课程广场',
  },
}

export function resolveAssistantTab(rawTab: unknown): AssistantTab {
  const item = Array.isArray(rawTab) ? rawTab[0] : rawTab
  return item === 'mindmap' ? 'mindmap' : 'chat'
}

export function getAssistantEntryMeta(tab: AssistantTab): AssistantEntryMeta {
  return ENTRY_META_MAP[tab]
}

export function buildNoteAssistantRoute(noteId: number, tab: AssistantTab) {
  return {
    path: `/notes/${noteId}`,
    query: { aiTab: tab },
  }
}
