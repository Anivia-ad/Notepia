import type { Course } from '@/types/course'
import { get } from '@/utils/request'

export const listCourse = () => get<Course[]>('/course')
