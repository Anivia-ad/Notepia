import { describe, expect, test } from 'vitest'
import {
  buildContentHealthDisplay,
  buildTimelineSeries,
  buildTopUserSeries,
} from '../admin-stats'
import type {
  AdminStatsContentHealth,
  AdminStatsTimelinePoint,
  AdminStatsTopUser,
} from '@/types/admin'

describe('buildTimelineSeries', () => {
  test('null / undefined / 空数组 → 全部空数组', () => {
    expect(buildTimelineSeries(null)).toEqual({ dates: [], newUsers: [], newNotes: [], newComments: [] })
    expect(buildTimelineSeries(undefined)).toEqual({ dates: [], newUsers: [], newNotes: [], newComments: [] })
    expect(buildTimelineSeries([])).toEqual({ dates: [], newUsers: [], newNotes: [], newComments: [] })
  })

  test('保留后端日期顺序，不二次排序', () => {
    const input: AdminStatsTimelinePoint[] = [
      { date: '2026-05-29', newUsers: 1, newNotes: 0, newComments: 0 },
      { date: '2026-05-30', newUsers: 0, newNotes: 0, newComments: 0 },
      { date: '2026-05-31', newUsers: 3, newNotes: 4, newComments: 5 },
    ]
    const series = buildTimelineSeries(input)
    expect(series.dates).toEqual(['2026-05-29', '2026-05-30', '2026-05-31'])
    expect(series.newUsers).toEqual([1, 0, 3])
    expect(series.newComments).toEqual([0, 0, 5])
  })

  test('字段缺失或非数字 → 0', () => {
    const input = [
      { date: '2026-05-31', newUsers: undefined as unknown as number, newNotes: NaN, newComments: 'x' as unknown as number },
    ]
    const series = buildTimelineSeries(input as AdminStatsTimelinePoint[])
    expect(series.newUsers).toEqual([0])
    expect(series.newNotes).toEqual([0])
    expect(series.newComments).toEqual([0])
  })
})

describe('buildTopUserSeries', () => {
  test('null / 空 → 三组空数组', () => {
    expect(buildTopUserSeries(null)).toEqual({ usernames: [], noteCounts: [], commentCounts: [] })
    expect(buildTopUserSeries([])).toEqual({ usernames: [], noteCounts: [], commentCounts: [] })
  })

  test('保持后端顺序并归一化字段', () => {
    const input: AdminStatsTopUser[] = [
      { userId: 1, username: 'alice', avatar: null, noteCount: 8, commentCount: 12, totalViews: 100 },
      { userId: 2, username: 'bob', avatar: '/a.png', noteCount: 5, commentCount: 6, totalViews: 60 },
    ]
    const series = buildTopUserSeries(input)
    expect(series.usernames).toEqual(['alice', 'bob'])
    expect(series.noteCounts).toEqual([8, 5])
    expect(series.commentCounts).toEqual([12, 6])
  })

  test('用户名空字符串 fallback 到 匿名', () => {
    const input = [
      { userId: 1, username: '', avatar: null, noteCount: 3, commentCount: 0, totalViews: 0 },
    ]
    const series = buildTopUserSeries(input as AdminStatsTopUser[])
    expect(series.usernames).toEqual(['匿名'])
  })
})

describe('buildContentHealthDisplay', () => {
  test('null / undefined → 全部 0', () => {
    expect(buildContentHealthDisplay(null)).toEqual({
      commentsPerNote: 0,
      avgViewsPerNote: 0,
      activeUserRatioPercent: 0,
    })
    expect(buildContentHealthDisplay(undefined)).toEqual({
      commentsPerNote: 0,
      avgViewsPerNote: 0,
      activeUserRatioPercent: 0,
    })
  })

  test('正常数值', () => {
    const input: AdminStatsContentHealth = {
      commentsPerNote: 1.25,
      avgViewsPerNote: 12.34,
      activeUserRatio: 0.42,
    }
    const display = buildContentHealthDisplay(input)
    expect(display.commentsPerNote).toBe(1.25)
    expect(display.avgViewsPerNote).toBe(12.34)
    expect(display.activeUserRatioPercent).toBe(42)
  })

  test('activeUserRatio 转百分比保留 1 位小数', () => {
    const input: AdminStatsContentHealth = {
      commentsPerNote: 0,
      avgViewsPerNote: 0,
      activeUserRatio: 0.1234,
    }
    const display = buildContentHealthDisplay(input)
    // 0.1234 * 1000 / 10 = 12.34 → Math.round 到 12.3
    expect(display.activeUserRatioPercent).toBe(12.3)
  })

  test('NaN 字段回退 0', () => {
    const input = {
      commentsPerNote: NaN,
      avgViewsPerNote: 'x' as unknown as number,
      activeUserRatio: undefined as unknown as number,
    }
    const display = buildContentHealthDisplay(input as AdminStatsContentHealth)
    expect(display.commentsPerNote).toBe(0)
    expect(display.avgViewsPerNote).toBe(0)
    expect(display.activeUserRatioPercent).toBe(0)
  })
})
