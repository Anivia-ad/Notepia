import { describe, expect, it } from 'vitest'
import type { Course } from '@/types/course'
import {
  buildDepartmentOptions,
  filterCourses,
  formatDepartmentLabel,
  formatDepartmentShortLabel,
  getCourseNoteCount,
  splitHighlightSegments,
} from '@/utils/courseDiscovery'

function makeCourse(id: number, name: string, department: string, noteCount?: number): Course {
  return {
    id,
    name,
    department,
    createTime: '2026-04-01 08:00:00',
    updateTime: '2026-04-01 08:00:00',
    noteCount,
  }
}

const sampleCourses: Course[] = [
  makeCourse(7, '操作系统', '计算机科学与技术学院', 2),
  makeCourse(9, '计算机网络', '计算机科学与技术学院', 3),
  makeCourse(10, '网络安全', '网络空间安全学院', 0),
  makeCourse(14, '软件工程', '软件学院', 2),
  makeCourse(15, '人工智能', '人工智能学院', 1),
  makeCourse(17, '大数据处理技术', '数据科学学院', 0),
  makeCourse(21, '操作系统', '演示学院', 1),
  makeCourse(39, 'C++ 程序设计 (1)', '未知新学院'),
  makeCourse(40, '通识研讨课', '   ', 0),
]

describe('courseDiscovery helpers', () => {
  it('formats known department labels, handles blank fallback, and guards Object.prototype keys', () => {
    expect(formatDepartmentLabel('  软件学院  ')).toBe('软件学院')
    expect(formatDepartmentLabel('   ')).toBe('未分类院系')
    expect(formatDepartmentLabel(null)).toBe('未分类院系')

    expect(formatDepartmentShortLabel('计算机科学与技术学院')).toBe('计科学院')
    expect(formatDepartmentShortLabel('网络空间安全学院')).toBe('网安学院')
    expect(formatDepartmentShortLabel('人工智能学院')).toBe('人工智能')
    expect(formatDepartmentShortLabel('数据科学学院')).toBe('数据科学')
    expect(formatDepartmentShortLabel('未知新学院')).toBe('未知新学院')
    expect(formatDepartmentShortLabel('  ')).toBe('未分类院系')
    expect(formatDepartmentShortLabel('constructor')).toBe('constructor')
    expect(formatDepartmentShortLabel('toString')).toBe('toString')
  })

  it('normalizes course note counts safely', () => {
    expect(getCourseNoteCount(sampleCourses[0])).toBe(2)
    expect(getCourseNoteCount(sampleCourses[2])).toBe(0)
    expect(getCourseNoteCount({ noteCount: undefined })).toBe(0)
    expect(getCourseNoteCount({ noteCount: -3 })).toBe(0)
    expect(getCourseNoteCount({ noteCount: 4.9 })).toBe(4)
  })

  it('builds department options in first-seen order with normalized counts', () => {
    const options = buildDepartmentOptions(sampleCourses)
    expect(options).toEqual([
      { name: '计算机科学与技术学院', shortName: '计科学院', count: 2 },
      { name: '网络空间安全学院', shortName: '网安学院', count: 1 },
      { name: '软件学院', shortName: '软件学院', count: 1 },
      { name: '人工智能学院', shortName: '人工智能', count: 1 },
      { name: '数据科学学院', shortName: '数据科学', count: 1 },
      { name: '演示学院', shortName: '演示学院', count: 1 },
      { name: '未知新学院', shortName: '未知新学院', count: 1 },
      { name: '未分类院系', shortName: '未分类院系', count: 1 },
    ])
  })

  it('filters by department when keyword is empty and searches normalized label across all departments', () => {
    const deptOnly = filterCourses(sampleCourses, {
      keyword: '   ',
      department: '计算机科学与技术学院',
    })
    expect(deptOnly.map((item) => item.id)).toEqual([7, 9])

    const crossDeptMatch = filterCourses(sampleCourses, {
      keyword: '操作系统',
      department: '软件学院',
    })
    expect(crossDeptMatch.map((item) => item.id)).toEqual([7, 21])

    const deptKeywordMatch = filterCourses(sampleCourses, {
      keyword: '安全学院',
      department: '软件学院',
    })
    expect(deptKeywordMatch.map((item) => item.id)).toEqual([10])

    const uncategorizedMatch = filterCourses(sampleCourses, {
      keyword: '未分类',
      department: '软件学院',
    })
    expect(uncategorizedMatch.map((item) => item.id)).toEqual([40])
  })

  it('splits case-insensitive highlight segments safely including regex special characters', () => {
    expect(splitHighlightSegments('', 'TCP')).toEqual([])
    expect(splitHighlightSegments('计算机网络', '')).toEqual([
      { text: '计算机网络', matched: false },
    ])
    expect(splitHighlightSegments('TCP 可靠传输与 tcpdump', 'tcp')).toEqual([
      { text: 'TCP', matched: true },
      { text: ' 可靠传输与 ', matched: false },
      { text: 'tcp', matched: true },
      { text: 'dump', matched: false },
    ])
    expect(splitHighlightSegments('C++ 程序设计 (1)', 'c++')).toEqual([
      { text: 'C++', matched: true },
      { text: ' 程序设计 (1)', matched: false },
    ])
    expect(splitHighlightSegments('C++ 程序设计 (1)', '(1)')).toEqual([
      { text: 'C++ 程序设计 ', matched: false },
      { text: '(1)', matched: true },
    ])
  })
})
