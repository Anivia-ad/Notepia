import type { AdminStatsContentHealth, AdminStatsTimelinePoint, AdminStatsTopUser } from '@/types/admin'

export interface TimelineSeries {
  dates: string[]
  newUsers: number[]
  newNotes: number[]
  newComments: number[]
}

export interface TopUserSeries {
  usernames: string[]
  noteCounts: number[]
  commentCounts: number[]
}

export interface ContentHealthDisplay {
  commentsPerNote: number
  avgViewsPerNote: number
  activeUserRatioPercent: number
}

const FALLBACK_NUMBER = 0

function safeNumber(value: unknown): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return FALLBACK_NUMBER
  }
  return value
}

/**
 * Timeline 后端已经按 range 长度补齐缺失日期。前端只做防御性归一化：
 * - null / undefined 列表 → 全部空数组
 * - 单个 point 的字段缺失 → 0
 * - 保留后端日期顺序，不再二次排序，避免和后端口径不一致
 */
export function buildTimelineSeries(points: AdminStatsTimelinePoint[] | null | undefined): TimelineSeries {
  if (!Array.isArray(points) || points.length === 0) {
    return { dates: [], newUsers: [], newNotes: [], newComments: [] }
  }

  return {
    dates: points.map((p) => (typeof p.date === 'string' ? p.date : '')),
    newUsers: points.map((p) => safeNumber(p.newUsers)),
    newNotes: points.map((p) => safeNumber(p.newNotes)),
    newComments: points.map((p) => safeNumber(p.newComments)),
  }
}

/**
 * Top 活跃用户：装配为横向柱图所需的三组并行数组。后端排序已经稳定
 * （score DESC, totalViews DESC, userId ASC），前端只做字段归一化。
 */
export function buildTopUserSeries(users: AdminStatsTopUser[] | null | undefined): TopUserSeries {
  if (!Array.isArray(users) || users.length === 0) {
    return { usernames: [], noteCounts: [], commentCounts: [] }
  }

  return {
    usernames: users.map((u) => (typeof u.username === 'string' && u.username.length > 0 ? u.username : '匿名')),
    noteCounts: users.map((u) => safeNumber(u.noteCount)),
    commentCounts: users.map((u) => safeNumber(u.commentCount)),
  }
}

/**
 * Content health：把后端的 BigDecimal 序列化（可能是 number 或 string）统一规约为 number，
 * 并把 activeUserRatio 转为 0~100 的展示用百分比，避免每个调用方各做一次转换。
 */
export function buildContentHealthDisplay(
  health: AdminStatsContentHealth | null | undefined,
): ContentHealthDisplay {
  if (!health) {
    return { commentsPerNote: 0, avgViewsPerNote: 0, activeUserRatioPercent: 0 }
  }

  const commentsPerNote = safeNumber(health.commentsPerNote)
  const avgViewsPerNote = safeNumber(health.avgViewsPerNote)
  const activeUserRatio = safeNumber(health.activeUserRatio)

  // 0~1 的小数 → 0~100 的百分比，保留 1 位小数
  const activeUserRatioPercent = Math.round(activeUserRatio * 1000) / 10

  return { commentsPerNote, avgViewsPerNote, activeUserRatioPercent }
}
