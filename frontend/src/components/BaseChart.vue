<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { ECharts, EChartsCoreOption } from 'echarts/core'
import { useUiPreferencesStore } from '@/stores/uiPreferences'

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  CanvasRenderer,
])

const props = withDefaults(
  defineProps<{
    option: EChartsCoreOption
    height?: string
    loading?: boolean
  }>(),
  {
    height: '320px',
    loading: false,
  },
)

const { isDark } = storeToRefs(useUiPreferencesStore())
const chartRef = shallowRef<HTMLDivElement>()
const chartInstance = shallowRef<ECharts>()
let resizeObserver: ResizeObserver | undefined

function renderChart() {
  if (!chartRef.value) return

  if (!chartInstance.value) {
    chartInstance.value = echarts.init(chartRef.value)
  }

  chartInstance.value.setOption(props.option, true)
}

function resizeChart() {
  chartInstance.value?.resize()
}

watch(
  () => props.option,
  () => {
    renderChart()
  },
  { deep: true },
)

watch(
  [() => props.loading, isDark],
  ([loading, dark]) => {
    if (!chartInstance.value) return

    if (loading) {
      chartInstance.value.showLoading('default', {
        text: '加载中',
        color: dark ? '#52b2b8' : '#2f6f73',
        textColor: dark ? '#8b9ca7' : '#596672',
        maskColor: dark ? 'rgba(26, 33, 38, 0.78)' : 'rgba(255, 255, 255, 0.78)',
      })
    } else {
      chartInstance.value.hideLoading()
    }
  },
)

onMounted(async () => {
  await nextTick()
  renderChart()

  if (chartRef.value) {
    resizeObserver = new ResizeObserver(() => {
      resizeChart()
    })
    resizeObserver.observe(chartRef.value)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  chartInstance.value?.dispose()
  chartInstance.value = undefined
})
</script>

<template>
  <div ref="chartRef" class="base-chart" :style="{ height }" />
</template>

<style scoped>
.base-chart {
  width: 100%;
  min-height: 240px;
}
</style>
