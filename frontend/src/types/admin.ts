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
