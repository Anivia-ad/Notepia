import type { CommentCreateRequest, CommentItem } from '@/types/comment'
import { get, post } from '@/utils/request'

export const getNoteComments = (noteId: number) => get<CommentItem[]>(`/note/${noteId}/comments`)

export const createComment = (data: CommentCreateRequest) =>
  post<void, CommentCreateRequest>('/user/comments', data)
