import type { Course } from '@/types/course'
import { get, type RequestConfig } from '@/utils/request'

export function listCourse(config?: RequestConfig): Promise<Course[]> {
  return get<Course[]>('/course', config)
}
