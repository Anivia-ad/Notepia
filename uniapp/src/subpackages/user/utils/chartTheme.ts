import { type CourseStatItem, truncateCourseLabel } from '@/utils/courseStats'
import type {
  UChartsInitOptions,
  UChartsSyntheticTouchEvent,
  UChartsTouchPoint,
} from '../vendor/u-charts.min.js'

export type CourseStatsMetric = 'share' | 'views'
export type ChartThemeMode = 'light' | 'dark'

export interface ChartThemePalette {
  surface: string
  shareBar: string
  viewsBar: string
  highlight: string
  axis: string
  tick: string
  grid: string
  tooltipBg: string
  tooltipText: string
}

export const LIGHT_CHART_PALETTE: ChartThemePalette = {
  surface: '#faf9f5',
  shareBar: '#c96442',
  viewsBar: '#141413',
  highlight: '#d97757',
  axis: '#5e5d59',
  tick: '#87867f',
  grid: '#e8e6dc',
  tooltipBg: '#141413',
  tooltipText: '#faf9f5',
}

export const DARK_CHART_PALETTE: ChartThemePalette = {
  surface: '#30302e',
  shareBar: '#d97757',
  viewsBar: '#e8e6dc',
  highlight: '#d97757',
  axis: '#b0aea5',
  tick: '#87867f',
  grid: '#3d3d3a',
  tooltipBg: '#30302e',
  tooltipText: '#faf9f5',
}

export const CHART_SCROLL_THRESHOLD = 5

export function getChartPalette(theme: ChartThemeMode = 'light'): ChartThemePalette {
  return theme === 'dark' ? DARK_CHART_PALETTE : LIGHT_CHART_PALETTE
}

export function computeYAxisMax(maxValue: number, metric: CourseStatsMetric): number | undefined {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return 4
  }
  if (maxValue <= 4) {
    return 4
  }
  if (metric === 'share') {
    return Math.ceil(maxValue / 4) * 4
  }
  return undefined
}

export interface BuildChartConfigInput {
  stats: CourseStatItem[]
  metric: CourseStatsMetric
  width: number
  height: number
  dpr: number
  context: unknown
  canvas2d?: boolean
  theme?: ChartThemeMode
}

export function buildCourseStatsChartOptions(input: BuildChartConfigInput): UChartsInitOptions {
  const safeDpr = Number.isFinite(input.dpr) && input.dpr > 0 ? input.dpr : 1
  const safeWidth = Math.max(120, Math.round(input.width))
  const safeHeight = Math.max(120, Math.round(input.height))
  const palette = getChartPalette(input.theme)
  const categories = input.stats.map((item) => truncateCourseLabel(item.courseName, 6))
  const values = input.stats.map((item) =>
    input.metric === 'share' ? item.noteCount : item.totalViews,
  )
  const maxValue = values.reduce((acc, val) => (val > acc ? val : acc), 0)
  const yAxisMax = computeYAxisMax(maxValue, input.metric)
  const enableScroll = input.stats.length > CHART_SCROLL_THRESHOLD
  const activeColor = input.metric === 'share' ? palette.shareBar : palette.viewsBar
  const topRadius = Math.round(6 * safeDpr)

  return {
    type: 'column',
    context: input.context,
    width: Math.round(safeWidth * safeDpr),
    height: Math.round(safeHeight * safeDpr),
    pixelRatio: safeDpr,
    canvas2d: input.canvas2d ?? true,
    background: palette.surface,
    animation: true,
    timing: 'easeOut',
    duration: 400,
    padding: [20, 14, 12, 10],
    fontSize: 11,
    fontColor: palette.axis,
    dataLabel: true,
    dataPointShape: false,
    enableScroll,
    touchMoveLimit: 60,
    categories,
    series: [
      {
        name: input.metric === 'share' ? '分享篇数' : '总浏览量',
        data: values,
        color: activeColor,
        textColor: palette.tick,
        textSize: 11,
      },
    ],
    legend: {
      show: false,
    },
    xAxis: {
      disableGrid: true,
      axisLine: true,
      axisLineColor: palette.grid,
      fontColor: palette.axis,
      fontSize: 11,
      lineHeight: 18,
      marginTop: 6,
      rotateLabel: input.stats.length > 3,
      rotateAngle: 30,
      itemCount: CHART_SCROLL_THRESHOLD,
      scrollShow: enableScroll,
      scrollColor: palette.axis,
      scrollBackgroundColor: palette.grid,
    },
    yAxis: {
      disabled: false,
      disableGrid: false,
      gridType: 'dash',
      dashLength: 4,
      gridColor: palette.grid,
      splitNumber: 4,
      padding: 8,
      data: [
        {
          min: 0,
          max: yAxisMax,
          tofix: 0,
          fontColor: palette.axis,
          fontSize: 11,
          formatter: (val: number) => String(Math.round(Number(val) || 0)),
        },
      ],
    },
    extra: {
      column: {
        type: 'group',
        width: 28,
        categoryGap: 8,
        seriesGap: 2,
        activeBgColor: palette.highlight,
        activeBgOpacity: 0.14,
        barBorderCircle: false,
        barBorderRadius: [topRadius, topRadius, 0, 0],
      },
      tooltip: {
        showBox: true,
        showArrow: true,
        showCategory: false,
        bgColor: palette.tooltipBg,
        bgOpacity: 0.94,
        borderColor: palette.tooltipBg,
        borderWidth: 0,
        borderRadius: Math.round(6 * safeDpr),
        boxPadding: 6,
        fontColor: palette.tooltipText,
        fontSize: 12,
        lineHeight: 18,
        legendShow: true,
        legendShape: 'square',
      },
    },
  }
}

export function formatCourseTooltipText(stat: CourseStatItem, metric: CourseStatsMetric): string {
  return metric === 'share'
    ? `${stat.courseName}：${stat.noteCount} 篇笔记`
    : `${stat.courseName}：${stat.totalViews} 次浏览`
}

export interface CanvasRectLike {
  left: number
  top: number
}

interface RawTouchItemLike {
  x?: unknown
  y?: unknown
  clientX?: unknown
  clientY?: unknown
}

export interface RawCanvasTouchEventLike {
  changedTouches?: ArrayLike<RawTouchItemLike>
  touches?: ArrayLike<RawTouchItemLike>
  detail?:
    | number
    | {
        x?: unknown
        y?: unknown
      }
}

function extractTouchPoint(
  rawTouch: RawTouchItemLike,
  rect: CanvasRectLike,
  preferClientOffset: boolean,
): UChartsTouchPoint | null {
  if (!preferClientOffset && typeof rawTouch.x === 'number' && typeof rawTouch.y === 'number') {
    return { x: rawTouch.x, y: rawTouch.y }
  }
  if (typeof rawTouch.clientX === 'number' && typeof rawTouch.clientY === 'number') {
    return { x: rawTouch.clientX - rect.left, y: rawTouch.clientY - rect.top }
  }
  if (typeof rawTouch.x === 'number' && typeof rawTouch.y === 'number') {
    return { x: rawTouch.x, y: rawTouch.y }
  }
  return null
}

function extractDetailTouchPoint(
  detail: RawCanvasTouchEventLike['detail'],
  rect: CanvasRectLike,
): UChartsTouchPoint | null {
  if (typeof detail !== 'object' || detail === null) {
    return null
  }
  if (typeof detail.x !== 'number' || typeof detail.y !== 'number') {
    return null
  }
  return { x: detail.x - rect.left, y: detail.y - rect.top }
}

export function buildSyntheticTouchEvent(
  event: RawCanvasTouchEventLike,
  rect: CanvasRectLike,
  preferClientOffset = false,
): UChartsSyntheticTouchEvent | null {
  const rawTouch = event.changedTouches?.[0] ?? event.touches?.[0]
  if (rawTouch) {
    const point = extractTouchPoint(rawTouch, rect, preferClientOffset)
    return point ? { changedTouches: [point] } : null
  }

  const detailPoint = extractDetailTouchPoint(event.detail, rect)
  return detailPoint ? { changedTouches: [detailPoint] } : null
}
