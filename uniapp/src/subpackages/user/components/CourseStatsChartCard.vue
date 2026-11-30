<template>
  <AppCard padding="md">
    <view class="flex flex-col gap-3">
      <view class="flex flex-row items-center justify-between gap-2">
        <view class="flex flex-col gap-0.5">
          <text class="text-[34rpx] font-medium leading-[1.3] text-ink">{{ chartTitle }}</text>
          <text class="text-xs text-subtle">{{ chartHint }}</text>
        </view>
        <view
          class="inline-flex shrink-0 items-center rounded-full border border-line-warm bg-surface-sand px-2.5 py-1 text-xs font-medium text-ink-charcoal"
        >
          <text class="leading-none">{{ unitLabel }}</text>
        </view>
      </view>

      <view
        v-if="chartUnavailable"
        class="flex h-[240rpx] items-center justify-center rounded-xl bg-canvas px-4 text-center"
      >
        <text class="text-sm text-muted">当前环境暂不支持图表画布，请查看下方完整课程排行。</text>
      </view>

      <view v-else class="h-[460rpx] w-full">
        <!-- #ifdef MP-WEIXIN -->
        <canvas
          id="courseStatsCanvas"
          canvas-id="courseStatsCanvas"
          type="2d"
          class="h-[460rpx] w-full"
          @touchstart="handleTouchStart"
          @touchmove="handleTouchMove"
          @touchend="handleTouchEnd"
        />
        <!-- #endif -->
        <!-- #ifndef MP-WEIXIN -->
        <canvas
          id="courseStatsCanvas"
          canvas-id="courseStatsCanvas"
          class="h-[460rpx] w-full"
          @touchstart="handleTouchStart"
          @touchmove="handleTouchMove"
          @touchend="handleTouchEnd"
          @tap="handleCanvasTap"
        />
        <!-- #endif -->
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import AppCard from '@/components/AppCard.vue'
import type { CourseStatItem } from '@/utils/courseStats'
import {
  CHART_SCROLL_THRESHOLD,
  type CanvasRectLike,
  type CourseStatsMetric,
  type RawCanvasTouchEventLike,
  buildCourseStatsChartOptions,
  buildSyntheticTouchEvent,
  formatCourseTooltipText,
} from '../utils/chartTheme'
import uCharts, {
  type UChartsInstance,
  type UChartsSyntheticTouchEvent,
} from '../vendor/u-charts.min.js'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  stats: CourseStatItem[]
  metric: CourseStatsMetric
}

const props = defineProps<Props>()

const instance = getCurrentInstance()
const chartUnavailable = ref(false)

let chartInstance: UChartsInstance | null = null
let canvasContext: unknown = null
let canvasWidth = 310
let canvasHeight = 230
let canvasDpr = 1
let isCanvas2d = true
let canvasRect: CanvasRectLike = { left: 0, top: 0 }
let touchStartX = 0
let touchStartY = 0
let didScroll = false
let unmounted = false
let querySeq = 0

const chartTitle = computed(() => (props.metric === 'share' ? '各课程分享篇数' : '各课程总浏览量'))
const unitLabel = computed(() => (props.metric === 'share' ? '单位：篇' : '单位：次浏览'))
const chartHint = computed(() =>
  props.stats.length > CHART_SCROLL_THRESHOLD
    ? '左右轻滑查看全部课程，轻触柱体看详情'
    : '轻触柱体可查看课程完整名称与数值',
)

function resolveDevicePixelRatio(): number {
  try {
    if (typeof uni.getWindowInfo === 'function') {
      const info = uni.getWindowInfo()
      if (typeof info?.pixelRatio === 'number' && info.pixelRatio > 0) {
        return info.pixelRatio
      }
    }
  } catch {
    // 降级到 getSystemInfoSync
  }

  try {
    const sys = uni.getSystemInfoSync()
    if (typeof sys?.pixelRatio === 'number' && sys.pixelRatio > 0) {
      return sys.pixelRatio
    }
  } catch {
    // 使用默认倍率
  }

  return 2
}

interface Canvas2dNodeLike {
  width: number
  height: number
  getContext: (type: string) => unknown
}

interface SelectorNodeResultLike {
  node?: unknown
  width?: number
  height?: number
  left?: number
  top?: number
}

function isCanvas2dNode(value: unknown): value is Canvas2dNodeLike {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const candidate = value as Partial<Canvas2dNodeLike>
  return typeof candidate.getContext === 'function'
}

function showTooltipForEvent(synthetic: UChartsSyntheticTouchEvent): void {
  if (!chartInstance) {
    return
  }
  chartInstance.showToolTip(synthetic, {
    formatter: (_item, _category, index) => {
      const stat = props.stats[index]
      if (!stat) {
        return ''
      }
      return formatCourseTooltipText(stat, props.metric)
    },
  })
}

function renderWithExistingContext(): void {
  if (!chartInstance || !canvasContext || props.stats.length === 0) {
    return
  }
  delete chartInstance.opts.tooltip
  const nextOptions = buildCourseStatsChartOptions({
    stats: props.stats,
    metric: props.metric,
    width: canvasWidth,
    height: canvasHeight,
    dpr: canvasDpr,
    context: canvasContext,
    canvas2d: isCanvas2d,
  })
  chartInstance.updateData({
    ...nextOptions,
    scrollPosition: 'left',
  })
}

function initOrUpdateChart(): void {
  if (unmounted || props.stats.length === 0) {
    return
  }

  if (chartInstance && canvasContext) {
    querySeq += 1
    renderWithExistingContext()
    return
  }

  const currentQuerySeq = ++querySeq
  const query = uni.createSelectorQuery()
  if (instance?.proxy) {
    query.in(instance.proxy)
  }

  // #ifdef MP-WEIXIN
  query
    .select('#courseStatsCanvas')
    .fields({ node: true, size: true, rect: true }, (rawRes) => {
      if (unmounted || currentQuerySeq !== querySeq) {
        return
      }
      const res = (Array.isArray(rawRes) ? rawRes[0] : rawRes) as SelectorNodeResultLike | null
      if (!res || !isCanvas2dNode(res.node)) {
        chartUnavailable.value = true
        return
      }

      const ctx = res.node.getContext('2d')
      if (!ctx) {
        chartUnavailable.value = true
        return
      }

      const width = typeof res.width === 'number' && res.width > 0 ? res.width : 310
      const height = typeof res.height === 'number' && res.height > 0 ? res.height : 230
      const dpr = resolveDevicePixelRatio()

      res.node.width = Math.round(width * dpr)
      res.node.height = Math.round(height * dpr)
      // 禁止调用 ctx.scale(dpr, dpr)，uCharts 内部已按 opts.pix = dpr 缩放绘图坐标

      canvasWidth = width
      canvasHeight = height
      canvasDpr = dpr
      isCanvas2d = true
      canvasContext = ctx
      canvasRect = {
        left: typeof res.left === 'number' ? res.left : 0,
        top: typeof res.top === 'number' ? res.top : 0,
      }

      try {
        if (chartInstance) {
          chartInstance.stopAnimation()
        }
        const options = buildCourseStatsChartOptions({
          stats: props.stats,
          metric: props.metric,
          width: canvasWidth,
          height: canvasHeight,
          dpr: canvasDpr,
          context: canvasContext,
          canvas2d: true,
        })
        chartInstance = new uCharts(options)
      } catch {
        chartInstance = null
        chartUnavailable.value = true
      }
    })
    .exec()
  // #endif

  // #ifndef MP-WEIXIN
  query
    .select('#courseStatsCanvas')
    .boundingClientRect((rawRes) => {
      if (unmounted || currentQuerySeq !== querySeq) {
        return
      }
      const res = (Array.isArray(rawRes) ? rawRes[0] : rawRes) as SelectorNodeResultLike | null
      const width = typeof res?.width === 'number' && res.width > 0 ? res.width : 310
      const height = typeof res?.height === 'number' && res.height > 0 ? res.height : 230

      canvasWidth = width
      canvasHeight = height
      canvasDpr = 1
      isCanvas2d = false
      canvasRect = {
        left: typeof res?.left === 'number' ? res.left : 0,
        top: typeof res?.top === 'number' ? res.top : 0,
      }

      try {
        if (chartInstance) {
          chartInstance.stopAnimation()
        }
        canvasContext = uni.createCanvasContext('courseStatsCanvas', instance?.proxy ?? undefined)
        const options = buildCourseStatsChartOptions({
          stats: props.stats,
          metric: props.metric,
          width: canvasWidth,
          height: canvasHeight,
          dpr: 1,
          context: canvasContext,
          canvas2d: false,
        })
        chartInstance = new uCharts(options)
      } catch {
        chartInstance = null
        chartUnavailable.value = true
      }
    })
    .exec()
  // #endif
}

function handleTouchStart(event: RawCanvasTouchEventLike): void {
  if (!chartInstance) {
    return
  }

  // #ifndef MP-WEIXIN
  const query = uni.createSelectorQuery()
  if (instance?.proxy) {
    query.in(instance.proxy)
  }
  query
    .select('#courseStatsCanvas')
    .boundingClientRect((rawRes) => {
      const res = (Array.isArray(rawRes) ? rawRes[0] : rawRes) as SelectorNodeResultLike | null
      if (res && typeof res.left === 'number' && typeof res.top === 'number') {
        canvasRect = { left: res.left, top: res.top }
      }
    })
    .exec()
  // #endif

  didScroll = false
  const synthetic = buildSyntheticTouchEvent(event, canvasRect, !isCanvas2d)
  if (!synthetic) {
    touchStartX = 0
    touchStartY = 0
    return
  }

  const startPoint = synthetic.changedTouches[0]
  touchStartX = startPoint?.x ?? 0
  touchStartY = startPoint?.y ?? 0

  if (props.stats.length > CHART_SCROLL_THRESHOLD) {
    chartInstance.scrollStart(synthetic)
  }
}

function handleTouchMove(event: RawCanvasTouchEventLike): void {
  if (!chartInstance) {
    return
  }

  const synthetic = buildSyntheticTouchEvent(event, canvasRect, !isCanvas2d)
  if (!synthetic) {
    return
  }
  const currentPoint = synthetic.changedTouches[0]
  const currentX = currentPoint?.x ?? 0
  const currentY = currentPoint?.y ?? 0
  if (Math.abs(currentX - touchStartX) > 4 || Math.abs(currentY - touchStartY) > 4) {
    didScroll = true
  }
  if (props.stats.length <= CHART_SCROLL_THRESHOLD) {
    return
  }
  chartInstance.scroll(synthetic)
}

function handleTouchEnd(event: RawCanvasTouchEventLike): void {
  if (!chartInstance) {
    return
  }

  const synthetic = buildSyntheticTouchEvent(event, canvasRect, !isCanvas2d)
  if (props.stats.length > CHART_SCROLL_THRESHOLD && synthetic) {
    chartInstance.scrollEnd(synthetic)
  }

  // #ifdef MP-WEIXIN
  if (!didScroll && synthetic) {
    showTooltipForEvent(synthetic)
  }
  // #endif
}

// #ifndef MP-WEIXIN
function handleCanvasTap(event: RawCanvasTouchEventLike): void {
  if (!chartInstance || didScroll) {
    didScroll = false
    return
  }
  const synthetic = buildSyntheticTouchEvent(event, canvasRect, true)
  if (synthetic) {
    showTooltipForEvent(synthetic)
  }
}
// #endif

function stopChartAnimation(): void {
  if (chartInstance) {
    chartInstance.stopAnimation()
  }
}

watch(
  () => [props.stats, props.metric] as const,
  () => {
    void nextTick(() => {
      initOrUpdateChart()
    })
  },
)

onMounted(() => {
  void nextTick(() => {
    initOrUpdateChart()
  })
})

onUnmounted(() => {
  unmounted = true
  querySeq += 1
  stopChartAnimation()
  chartInstance = null
  canvasContext = null
})

defineExpose({
  stopChartAnimation,
})
</script>
