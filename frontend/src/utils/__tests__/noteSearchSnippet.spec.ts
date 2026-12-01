import { describe, expect, it } from 'vitest'
import { buildNoteSearchSnippet, splitSearchHighlightSegments } from '../noteSearchSnippet'
import type { NoteSearchItem } from '@/types/note'

describe('splitSearchHighlightSegments', () => {
  it('splits case-insensitive matches across multiple occurrences', () => {
    expect(splitSearchHighlightSegments('个人中心与个人资料设置', '个人')).toEqual([
      { text: '个人', matched: true },
      { text: '中心与', matched: false },
      { text: '个人', matched: true },
      { text: '资料设置', matched: false },
    ])

    expect(splitSearchHighlightSegments('Vue 3 vue-router', 'VUE')).toEqual([
      { text: 'Vue', matched: true },
      { text: ' 3 ', matched: false },
      { text: 'vue', matched: true },
      { text: '-router', matched: false },
    ])
  })

  it('escapes regex metacharacters safely', () => {
    expect(splitSearchHighlightSegments('C++ 与 a.b (test) 示例', 'C++')).toEqual([
      { text: 'C++', matched: true },
      { text: ' 与 a.b (test) 示例', matched: false },
    ])

    expect(splitSearchHighlightSegments('匹配 a.b 节点', 'a.b')).toEqual([
      { text: '匹配 ', matched: false },
      { text: 'a.b', matched: true },
      { text: ' 节点', matched: false },
    ])

    expect(splitSearchHighlightSegments('函数 (test) 说明', '(test)')).toEqual([
      { text: '函数 ', matched: false },
      { text: '(test)', matched: true },
      { text: ' 说明', matched: false },
    ])
  })

  it('returns unhighlighted text when keyword is empty or unmatched', () => {
    expect(splitSearchHighlightSegments('', '个人')).toEqual([])
    expect(splitSearchHighlightSegments('个人中心笔记', '   ')).toEqual([
      { text: '个人中心笔记', matched: false },
    ])
    expect(splitSearchHighlightSegments('软件工程实验', '数据库')).toEqual([
      { text: '软件工程实验', matched: false },
    ])
  })
})

describe('buildNoteSearchSnippet', () => {
  const sampleNote: NoteSearchItem = {
    id: 1,
    title: '修改个人信息技术报告',
    courseId: 10,
    courseName: '软件工程',
    userId: 2,
    username: 'ami',
    nickname: '阿米',
    viewCount: 42,
    createTime: '2026-12-01T10:00:00',
    content: '# 1. 模块概述\n\n修改**个人信息**功能属于个人中心的一部分，用于维护基础资料。',
  }

  it('extracts plain-text snippet around content match without markdown syntax', () => {
    const snippet = buildNoteSearchSnippet(sampleNote, '个人')
    expect(snippet).toContain('个人信息')
    expect(snippet).not.toContain('**')
    expect(snippet).not.toContain('#')
  })

  it('falls back to title match when content does not contain keyword', () => {
    const note: NoteSearchItem = {
      ...sampleNote,
      content: '这里是通用正文内容',
    }
    expect(buildNoteSearchSnippet(note, '技术报告')).toContain('技术报告')
  })
})
