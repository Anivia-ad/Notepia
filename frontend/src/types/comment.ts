export interface CommentItem {
  id: number
  noteId: number
  userId: number
  username: string
  nickname?: string | null
  content: string
  createTime: string
}

export interface CommentCreateRequest {
  noteId: number
  content: string
}
