export type NoteSort = 'latest' | 'popular'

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

export interface NoteDetail extends NoteListItem {
  content: string
  updateTime: string
}

export interface NoteSearchItem extends NoteListItem {
  content: string
}

export interface NoteCreateRequest {
  title: string
  content: string
  courseId: number
}

export interface NoteCreateResponse {
  id: number
}

export type NoteUpdateRequest = NoteCreateRequest
