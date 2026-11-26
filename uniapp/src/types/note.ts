export interface NoteListItem {
  id: number
  title: string
  courseId: number
  courseName: string
  userId: number
  username: string
  nickname?: string | null
  viewCount: number
  createTime: string
}

export interface NoteSearchItem extends NoteListItem {
  content: string
}
