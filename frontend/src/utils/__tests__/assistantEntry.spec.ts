import { describe, expect, it } from 'vitest'
import {
  buildNoteAssistantRoute,
  getAssistantEntryMeta,
  resolveAssistantTab,
} from '../assistantEntry'

describe('assistantEntry helpers', () => {
  it('resolves valid assistantTab values and falls back safely', () => {
    expect(resolveAssistantTab('chat')).toBe('chat')
    expect(resolveAssistantTab('mindmap')).toBe('mindmap')
    expect(resolveAssistantTab(['mindmap', 'chat'])).toBe('mindmap')
    expect(resolveAssistantTab('unknown')).toBe('chat')
    expect(resolveAssistantTab(undefined)).toBe('chat')
  })

  it('builds target note detail route carrying aiTab query', () => {
    expect(buildNoteAssistantRoute(42, 'chat')).toEqual({
      path: '/notes/42',
      query: { aiTab: 'chat' },
    })
    expect(buildNoteAssistantRoute(42, 'mindmap')).toEqual({
      path: '/notes/42',
      query: { aiTab: 'mindmap' },
    })
  })

  it('returns tailored editorial metadata for chat and mindmap entry modes', () => {
    const chatMeta = getAssistantEntryMeta('chat')
    const mindmapMeta = getAssistantEntryMeta('mindmap')

    expect(chatMeta.tab).toBe('chat')
    expect(chatMeta.actionLabel).toContain('对话')
    expect(mindmapMeta.tab).toBe('mindmap')
    expect(mindmapMeta.actionLabel).toContain('导图')
    expect(chatMeta.title).not.toBe(mindmapMeta.title)
  })
})
