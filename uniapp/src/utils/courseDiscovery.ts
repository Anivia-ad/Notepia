import type { Course } from '@/types/course'

export interface DepartmentFilterOption {
  name: string
  shortName: string
  count: number
}

export interface HighlightSegment {
  text: string
  matched: boolean
}

export interface CourseFilterOptions {
  keyword?: string
  department?: string | null
}

const DEPARTMENT_SHORT_LABELS = new Map<string, string>([
  ['计算机科学与技术学院', '计科学院'],
  ['网络空间安全学院', '网安学院'],
  ['人工智能学院', '人工智能'],
  ['数据科学学院', '数据科学'],
  ['软件学院', '软件学院'],
  ['演示学院', '演示学院'],
])

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function formatDepartmentLabel(department: string | null | undefined): string {
  const trimmed = department?.trim() ?? ''
  return trimmed || '未分类院系'
}

export function formatDepartmentShortLabel(department: string | null | undefined): string {
  const normalized = formatDepartmentLabel(department)
  return DEPARTMENT_SHORT_LABELS.get(normalized) ?? normalized
}

export function getCourseNoteCount(course: Pick<Course, 'noteCount'> | null | undefined): number {
  const raw = course?.noteCount
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
    return 0
  }
  return Math.floor(raw)
}

export function buildDepartmentOptions(courses: readonly Course[]): DepartmentFilterOption[] {
  const counts = new Map<string, number>()

  for (const course of courses) {
    const dept = formatDepartmentLabel(course.department)
    counts.set(dept, (counts.get(dept) ?? 0) + 1)
  }

  const options: DepartmentFilterOption[] = []
  for (const [name, count] of counts.entries()) {
    options.push({
      name,
      shortName: formatDepartmentShortLabel(name),
      count,
    })
  }
  return options
}

export function filterCourses(
  courses: readonly Course[],
  options: CourseFilterOptions = {},
): Course[] {
  const query = options.keyword?.trim().toLowerCase() ?? ''
  if (query.length > 0) {
    return courses.filter((course) => {
      const name = course.name?.toLowerCase() ?? ''
      const department = formatDepartmentLabel(course.department).toLowerCase()
      return name.includes(query) || department.includes(query)
    })
  }

  const selectedDepartment = options.department?.trim() || null
  if (!selectedDepartment) {
    return [...courses]
  }

  return courses.filter((course) => formatDepartmentLabel(course.department) === selectedDepartment)
}

export function splitHighlightSegments(
  text: string | null | undefined,
  query: string | null | undefined,
): HighlightSegment[] {
  const source = typeof text === 'string' ? text : ''
  if (!source) {
    return []
  }

  const trimmedQuery = query?.trim() ?? ''
  if (!trimmedQuery) {
    return [{ text: source, matched: false }]
  }

  const lowerQuery = trimmedQuery.toLowerCase()
  const pattern = new RegExp(`(${escapeRegExp(trimmedQuery)})`, 'gi')
  const parts = source.split(pattern)
  const segments: HighlightSegment[] = []

  for (const part of parts) {
    if (!part) {
      continue
    }
    segments.push({
      text: part,
      matched: part.toLowerCase() === lowerQuery,
    })
  }

  return segments
}
