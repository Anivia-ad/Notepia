export interface AdminCourseStatsItem {
  courseId: number
  courseName: string
  noteCount: number
  totalViews: number
}

export interface AdminStats {
  totalUsers: number
  totalNotes: number
  totalComments: number
  totalViews: number
  topCourses: AdminCourseStatsItem[]
}

export interface AdminCommentItem {
  id: number
  noteId: number
  noteTitle: string
  userId: number
  username: string
  content: string
  createTime: string
}

export type AdminTimelineRange = 7 | 14 | 30

export interface AdminStatsTimelinePoint {
  date: string
  newUsers: number
  newNotes: number
  newComments: number
}

export interface AdminStatsTopUser {
  userId: number
  username: string
  avatar: string | null
  noteCount: number
  commentCount: number
  totalViews: number
}

export interface AdminStatsContentHealth {
  commentsPerNote: number
  avgViewsPerNote: number
  activeUserRatio: number
}
