declare module '*u-charts.min.js' {
  export interface UChartsTouchPoint {
    x: number
    y: number
  }

  export interface UChartsSyntheticTouchEvent {
    changedTouches: UChartsTouchPoint[]
  }

  export interface UChartsSeriesItem {
    name: string
    data: number[]
    color?: string
    textColor?: string
    textSize?: number
    legendShape?: string
  }

  export interface UChartsYAxisDataItem {
    min?: number
    max?: number
    tofix?: number
    unit?: string
    disabled?: boolean
    position?: 'left' | 'right'
    fontColor?: string
    fontSize?: number
    formatter?: (value: number, index: number, opts: unknown) => string
  }

  export interface UChartsShowToolTipOption {
    index?: number
    formatter?: (
      item: { name: string; data: number | string; color?: string },
      category: string | null,
      index: number,
      opts: unknown,
    ) => string
  }

  export interface UChartsInitOptions {
    type: 'column'
    context: unknown
    width: number
    height: number
    pixelRatio: number
    canvas2d?: boolean
    background?: string
    animation?: boolean
    timing?: 'easeIn' | 'easeOut' | 'easeInOut' | 'linear'
    duration?: number
    padding?: [number, number, number, number]
    fontSize?: number
    fontColor?: string
    dataLabel?: boolean
    dataPointShape?: boolean
    enableScroll?: boolean
    touchMoveLimit?: number
    categories: string[]
    series: UChartsSeriesItem[]
    legend?: {
      show?: boolean
    }
    xAxis?: {
      disableGrid?: boolean
      axisLine?: boolean
      axisLineColor?: string
      fontColor?: string
      fontSize?: number
      lineHeight?: number
      marginTop?: number
      rotateLabel?: boolean
      rotateAngle?: number
      itemCount?: number
      scrollShow?: boolean
      scrollColor?: string
      scrollBackgroundColor?: string
    }
    yAxis?: {
      disabled?: boolean
      disableGrid?: boolean
      gridType?: 'solid' | 'dash'
      dashLength?: number
      gridColor?: string
      splitNumber?: number
      padding?: number
      data?: UChartsYAxisDataItem[]
    }
    extra?: {
      column?: {
        type?: 'group' | 'stack'
        width?: number
        categoryGap?: number
        seriesGap?: number
        activeBgColor?: string
        activeBgOpacity?: number
        barBorderCircle?: boolean
        barBorderRadius?: [number, number, number, number]
      }
      tooltip?: {
        showBox?: boolean
        showArrow?: boolean
        showCategory?: boolean
        bgColor?: string
        bgOpacity?: number
        borderColor?: string
        borderWidth?: number
        borderRadius?: number
        boxPadding?: number
        fontColor?: string
        fontSize?: number
        lineHeight?: number
        legendShow?: boolean
        legendShape?: 'auto' | 'line' | 'triangle' | 'diamond' | 'circle' | 'rect' | 'square'
      }
    }
  }

  export interface UChartsInstance {
    opts: {
      tooltip?: unknown
    }
    updateData(
      data?: Partial<UChartsInitOptions> & {
        scrollPosition?: 'current' | 'left' | 'right'
      },
    ): void
    stopAnimation(): void
    scrollStart(event: UChartsSyntheticTouchEvent): void
    scroll(event: UChartsSyntheticTouchEvent): number | undefined
    scrollEnd(event: UChartsSyntheticTouchEvent): void
    showToolTip(event: UChartsSyntheticTouchEvent, option?: UChartsShowToolTipOption): void
  }

  export interface UChartsConstructor {
    new (opts: UChartsInitOptions): UChartsInstance
  }

  const uCharts: UChartsConstructor
  export default uCharts
}
