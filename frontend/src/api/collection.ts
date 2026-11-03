import type { CourseCollection } from '@/types/collection'
import { get } from '@/utils/request'

// 获取用户按课程分组的笔记合集列表
export const getUserCollections = () =>
  get<CourseCollection[]>('/user/note/collections')
