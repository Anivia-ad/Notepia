// 合集与系列相关类型定义
// 基于用户发布的笔记按课程分类形成合集

export interface CourseCollection {
  courseId: number
  courseName: string
  department: string
  noteCount: number
  totalViews: number
  latestNoteTime: string
}

export interface CollectionNoteItem {
  id: number
  title: string
  courseId: number
  courseName: string
  viewCount: number
  createTime: string
}
