<template>
  <section class="detail-panel">
    <div class="detail-header">
      <h2>按课程拆解分享和浏览表现</h2>

      <div v-if="courseStats.length > 0" class="detail-summary">
        <div class="summary-cell">
          <span class="summary-label">涉及课程</span>
          <strong class="tabular-nums">{{ courseStats.length }}</strong>
          <small>有内容沉淀的课程数</small>
        </div>
        <div class="summary-cell">
          <span class="summary-label">最高课程浏览量</span>
          <strong class="tabular-nums">{{ topViewedCourse?.totalViews ?? 0 }}</strong>
          <small>{{ topViewedCourse?.courseName ?? '暂无课程数据' }}</small>
        </div>
        <div class="summary-cell">
          <span class="summary-label">单课程最多笔记</span>
          <strong class="tabular-nums">{{ topSharedCourse?.noteCount ?? 0 }}</strong>
          <small>{{ topSharedCourse?.courseName ?? '暂无课程数据' }}</small>
        </div>
      </div>
    </div>

    <el-empty
      v-if="!loading && courseStats.length === 0"
      description="暂无笔记数据，暂时无法生成课程统计图表"
      :image-size="112"
    />

    <div v-else class="chart-grid">
      <article class="chart-card">
        <h3>各课程笔记分享数量</h3>
        <BaseChart :option="courseShareChartOption" :loading="loading" height="340px" />
      </article>

      <article class="chart-card">
        <h3>每个课程的总浏览量</h3>
        <BaseChart :option="courseViewsChartOption" :loading="loading" height="340px" />
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import type { EChartsCoreOption } from 'echarts/core'
import BaseChart from '@/components/BaseChart.vue'
import { useMobileViewport } from '@/composables/useMobileViewport'
import { useUiPreferencesStore } from '@/stores/uiPreferences'
import type { NoteListItem } from '@/types/note'
import {
  buildCourseStats,
  sortCourseStatsByShare,
  sortCourseStatsByViews,
} from '@/utils/courseStats'

const props = defineProps<{
  notes: NoteListItem[]
  loading: boolean
}>()

const { isDark } = storeToRefs(useUiPreferencesStore())
const { isMobile } = useMobileViewport()

interface TooltipDataPoint {
  name: string
  value: string | number
}

function extractTooltipDataPoint(params: unknown): TooltipDataPoint {
  const source = Array.isArray(params) ? params[0] : params

  if (source && typeof source === 'object') {
    const { name, value } = source as { name?: unknown; value?: unknown }

    return {
      name: typeof name === 'string' ? name : '',
      value: typeof value === 'number' || typeof value === 'string' ? value : 0,
    }
  }

  return {
    name: '',
    value: 0,
  }
}

const courseStats = computed(() => buildCourseStats(props.notes))
const courseShareStats = computed(() => sortCourseStatsByShare(courseStats.value))
const courseViewStats = computed(() => sortCourseStatsByViews(courseStats.value))

const topViewedCourse = computed(() => courseViewStats.value[0])
const topSharedCourse = computed(() => courseShareStats.value[0])

const chartTheme = computed(() => {
  if (isDark.value) {
    return {
      primary: '#52b2b8',
      primaryHover: '#6ac5cb',
      tertiary: '#e5a84b',
      tertiaryHover: '#f0bc6b',
      heading: '#eef3f6',
      muted: '#8b9ca7',
      border: '#2c373f',
      splitLine: '#232d34',
      tooltipBg: '#1a2126',
    }
  }
  return {
    primary: '#2f6f73',
    primaryHover: '#255b5e',
    tertiary: '#c48a3a',
    tertiaryHover: '#a97228',
    heading: '#172026',
    muted: '#596672',
    border: '#d9e1e8',
    splitLine: '#e9eef2',
    tooltipBg: '#ffffff',
  }
})

const courseShareChartOption = computed<EChartsCoreOption>(() => {
  const t = chartTheme.value
  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: t.tooltipBg,
      borderColor: t.border,
      textStyle: { color: t.heading },
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const item = extractTooltipDataPoint(params)
        return `${item.name}<br/>分享笔记：${item.value} 篇`
      },
    },
    grid: isMobile.value
      ? { top: 28, left: 36, right: 14, bottom: 72 }
      : { top: 32, left: 48, right: 24, bottom: 88 },
    xAxis: {
      type: 'category',
      data: courseShareStats.value.map((item) => item.courseName),
      axisLabel: { interval: 0, rotate: 28, color: t.muted },
      axisLine: { lineStyle: { color: t.border } },
    },
    yAxis: {
      type: 'value',
      name: '篇数',
      nameTextStyle: { color: t.muted },
      minInterval: 1,
      axisLabel: { color: t.muted },
      splitLine: { lineStyle: { color: t.splitLine } },
    },
    series: [
      {
        name: '分享篇数',
        type: 'bar',
        barWidth: 30,
        data: courseShareStats.value.map((item) => item.noteCount),
        itemStyle: { color: t.primary, borderRadius: [6, 6, 0, 0] },
        emphasis: { itemStyle: { color: t.primaryHover } },
        label: { show: true, position: 'top', color: t.heading, fontWeight: 600 },
      },
    ],
  }
})

const courseViewsChartOption = computed<EChartsCoreOption>(() => {
  const t = chartTheme.value
  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: t.tooltipBg,
      borderColor: t.border,
      textStyle: { color: t.heading },
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const item = extractTooltipDataPoint(params)
        return `${item.name}<br/>总浏览量：${item.value} 次`
      },
    },
    grid: isMobile.value
      ? { top: 28, left: 36, right: 14, bottom: 72 }
      : { top: 32, left: 48, right: 24, bottom: 88 },
    xAxis: {
      type: 'category',
      data: courseViewStats.value.map((item) => item.courseName),
      axisLabel: { interval: 0, rotate: 28, color: t.muted },
      axisLine: { lineStyle: { color: t.border } },
    },
    yAxis: {
      type: 'value',
      name: '浏览量',
      nameTextStyle: { color: t.muted },
      minInterval: 1,
      axisLabel: { color: t.muted },
      splitLine: { lineStyle: { color: t.splitLine } },
    },
    series: [
      {
        name: '总浏览量',
        type: 'bar',
        barWidth: 30,
        data: courseViewStats.value.map((item) => item.totalViews),
        itemStyle: { color: t.tertiary, borderRadius: [6, 6, 0, 0] },
        emphasis: { itemStyle: { color: t.tertiaryHover } },
        label: { show: true, position: 'top', color: t.heading, fontWeight: 600 },
      },
    ],
  }
})
</script>

<style scoped>
.detail-panel {
  grid-column: 1 / -1;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  padding: 24px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
}

.detail-header {
  display: grid;
  gap: 16px;
  margin-bottom: 24px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--app-border-soft);
}

.detail-header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--app-heading);
}

.detail-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.summary-cell {
  padding: 4px 20px;
  border-right: 1px solid var(--app-border-soft);
}

.summary-cell:first-child {
  padding-left: 0;
}

.summary-cell:last-child {
  border-right: 0;
}

.summary-label {
  display: block;
  color: var(--app-muted);
  font-size: 13px;
}

.summary-cell strong {
  display: block;
  margin-top: 6px;
  color: var(--app-heading);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.15;
}

.summary-cell small {
  display: block;
  margin-top: 4px;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  min-width: 0;
}

.chart-card {
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  padding: 20px;
  background: var(--app-surface-soft);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--radius-md);
}

.chart-card h3 {
  margin: 0 0 12px;
  color: var(--app-heading);
  font-size: 15px;
  font-weight: 600;
}

@media (max-width: 767px) {
  .detail-panel {
    padding: 18px 16px;
  }

  .detail-summary {
    grid-template-columns: 1fr;
  }

  .summary-cell {
    padding: 12px 0;
    border-right: 0;
    border-bottom: 1px solid var(--app-border-soft);
  }

  .summary-cell:last-child {
    border-bottom: 0;
  }

  .chart-grid {
    grid-template-columns: 1fr;
  }

  .chart-card {
    padding: 16px;
  }
}
</style>
