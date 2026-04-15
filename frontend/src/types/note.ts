export interface NoteListItem {
  id: number
  title: string
  courseId: number
  courseName: string
  userId: number
  username: string
  viewCount: number
  createTime: string
}

export interface NoteDetail extends NoteListItem {
  content: string
  updateTime: string
}
