import { describe, expect, it } from 'vitest'
import type { CourseStatItem } from '@/utils/courseStats'
import {
  DARK_CHART_PALETTE,
  LIGHT_CHART_PALETTE,
  buildCourseStatsChartOptions,
  buildSyntheticTouchEvent,
  computeYAxisMax,
  formatCourseTooltipText,
  getChartPalette,
} from '../utils/chartTheme'

const SAMPLE_STATS: CourseStatItem[] = [
  { courseId: 1, courseName: '计算机组成原理与体系结构', noteCount: 4, totalViews: 132 },
  { courseId: 2, courseName: '数据结构', noteCount: 3, totalViews: 96 },
  { courseId: 3, courseName: '操作系统', noteCount: 2, totalViews: 64 },
]

describe('chartTheme and uCharts option builder', () => {
  it('provides warm editorial palettes without cool blue or gray colors', () => {
    expect(getChartPalette('light')).toEqual(LIGHT_CHART_PALETTE)
    expect(getChartPalette('dark')).toEqual(DARK_CHART_PALETTE)
    expect(LIGHT_CHART_PALETTE.shareBar).toBe('#c96442')
    expect(LIGHT_CHART_PALETTE.viewsBar).toBe('#141413')
    expect(LIGHT_CHART_PALETTE.surface).toBe('#faf9f5')
  })

  it('prevents division by zero for 0 views and configures scroll threshold strictly at 5 courses', () => {
    expect(computeYAxisMax(0, 'views')).toBe(4)
    expect(computeYAxisMax(0, 'share')).toBe(4)
    expect(computeYAxisMax(3, 'share')).toBe(4)
    expect(computeYAxisMax(5, 'share')).toBe(8)
    expect(computeYAxisMax(132, 'views')).toBeUndefined()

    const mockCtx = {}
    const zeroViewOptions = buildCourseStatsChartOptions({
      stats: [{ courseId: 1, courseName: '微积分', noteCount: 1, totalViews: 0 }],
      metric: 'views',
      width: 320,
      height: 230,
      dpr: 2,
      context: mockCtx,
    })

    expect(zeroViewOptions.canvas2d).toBe(true)
    expect(zeroViewOptions.pixelRatio).toBe(2)
    expect(zeroViewOptions.width).toBe(640)
    expect(zeroViewOptions.height).toBe(460)
    expect(zeroViewOptions.enableScroll).toBe(false)
    expect(zeroViewOptions.yAxis?.data?.[0]?.min).toBe(0)
    expect(zeroViewOptions.yAxis?.data?.[0]?.max).toBe(4)
    expect(zeroViewOptions.yAxis?.data?.[0]?.tofix).toBe(0)
    expect(zeroViewOptions.series[0]?.color).toBe('#141413')
    expect(zeroViewOptions.extra?.column?.barBorderRadius).toEqual([12, 12, 0, 0])

    const fiveCourses = Array.from({ length: 5 }, (_, idx) => ({
      courseId: idx + 1,
      courseName: `课程${idx + 1}`,
      noteCount: idx + 1,
      totalViews: (idx + 1) * 10,
    }))
    const fiveOptions = buildCourseStatsChartOptions({
      stats: fiveCourses,
      metric: 'share',
      width: 320,
      height: 230,
      dpr: 2,
      context: mockCtx,
    })
    expect(fiveOptions.enableScroll).toBe(false)
    expect(fiveOptions.series[0]?.color).toBe('#c96442')

    const sixCourses = [
      ...fiveCourses,
      { courseId: 6, courseName: '编译原理', noteCount: 1, totalViews: 5 },
    ]
    const sixOptions = buildCourseStatsChartOptions({
      stats: sixCourses,
      metric: 'share',
      width: 320,
      height: 230,
      dpr: 2,
      context: mockCtx,
    })
    expect(sixOptions.enableScroll).toBe(true)
    expect(sixOptions.xAxis?.itemCount).toBe(5)
    expect(sixOptions.categories).toHaveLength(6)
    expect(
      buildCourseStatsChartOptions({
        stats: SAMPLE_STATS,
        metric: 'share',
        width: 320,
        height: 230,
        dpr: 1,
        context: mockCtx,
      }).categories[0],
    ).toBe('计算机组成原…')
  })

  it('builds synthetic touch events avoiding uCharts getTouches clientX offset bug and formats full course tooltips', () => {
    const mpEvent = buildSyntheticTouchEvent(
      { changedTouches: [{ x: 120, y: 80, clientX: 500, clientY: 700 }] },
      { left: 16, top: 200 },
      false,
    )
    expect(mpEvent).toEqual({ changedTouches: [{ x: 120, y: 80 }] })
    expect(mpEvent?.changedTouches[0]).not.toHaveProperty('clientX')

    const h5Event = buildSyntheticTouchEvent(
      { changedTouches: [{ clientX: 156, clientY: 320 }] },
      { left: 16, top: 200 },
      true,
    )
    expect(h5Event).toEqual({ changedTouches: [{ x: 140, y: 120 }] })

    const tapEvent = buildSyntheticTouchEvent(
      { detail: { x: 100, y: 260 } },
      { left: 20, top: 180 },
      true,
    )
    expect(tapEvent).toEqual({ changedTouches: [{ x: 80, y: 80 }] })

    expect(formatCourseTooltipText(SAMPLE_STATS[0]!, 'share')).toBe(
      '计算机组成原理与体系结构：4 篇笔记',
    )
    expect(formatCourseTooltipText(SAMPLE_STATS[0]!, 'views')).toBe(
      '计算机组成原理与体系结构：132 次浏览',
    )
  })
})
