<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import type { EChartsCoreOption } from 'echarts/core'
import BaseChart from '@/components/BaseChart.vue'
import {
  getAdminStats,
  getAdminStatsContentHealth,
  getAdminStatsTimeline,
  getAdminStatsTopUsers,
} from '@/api/admin'
import { useUiPreferencesStore } from '@/stores/uiPreferences'
import type {
  AdminStats,
  AdminStatsContentHealth,
  AdminStatsTimelinePoint,
  AdminStatsTopUser,
  AdminTimelineRange,
} from '@/types/admin'
import {
  buildContentHealthDisplay,
  buildTimelineSeries,
  buildTopUserSeries,
} from '@/utils/admin-stats'
import { extractErrorMessage } from '@/utils/request'

const TIMELINE_RANGES: AdminTimelineRange[] = [7, 14, 30]
const TOP_USER_LIMIT = 5

const { isDark } = storeToRefs(useUiPreferencesStore())

const loadingOverview = ref(false)
const loadingTimeline = ref(false)
const loadingTopUsers = ref(false)
const loadingContentHealth = ref(false)

const errorOverview = ref('')
const errorTimeline = ref('')
const errorTopUsers = ref('')
const errorContentHealth = ref('')

const stats = ref<AdminStats | null>(null)
const timelinePoints = ref<AdminStatsTimelinePoint[]>([])
const topUsers = ref<AdminStatsTopUser[]>([])
const contentHealth = ref<AdminStatsContentHealth | null>(null)

const timelineRange = ref<AdminTimelineRange>(30)

const overviewCards = computed(() => {
  if (!stats.value) {
    return []
  }
  return [
    { label: '用户总数', value: stats.value.totalUsers },
    { label: '笔记总数', value: stats.value.totalNotes },
    { label: '评论总数', value: stats.value.totalComments },
    { label: '总浏览量', value: stats.value.totalViews },
  ]
})

const chartPalette = computed(() => {
  if (isDark.value) {
    return {
      primary: '#52b2b8',
      secondary: '#52be87',
      tertiary: '#e5a84b',
      heading: '#eef3f6',
      muted: '#8b9ca7',
      border: '#2c373f',
      splitLine: '#232d34',
      tooltipBg: '#1a2126',
    }
  }
  return {
    primary: '#2f6f73',
    secondary: '#4c8c78',
    tertiary: '#c48a3a',
    heading: '#172026',
    muted: '#596672',
    border: '#d9e1e8',
    splitLine: '#e9eef2',
    tooltipBg: '#ffffff',
  }
})

const courseChartOption = computed<EChartsCoreOption>(() => {
  const courseStats = stats.value?.topCourses ?? []
  const c = chartPalette.value
  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: c.tooltipBg,
      borderColor: c.border,
      textStyle: { color: c.heading },
    },
    grid: { left: 40, right: 24, top: 32, bottom: 52 },
    xAxis: {
      type: 'category',
      axisLabel: { interval: 0, rotate: 20, color: c.muted },
      axisLine: { lineStyle: { color: c.border } },
      data: courseStats.map((item) => item.courseName),
    },
    yAxis: {
      type: 'value',
      name: '笔记数',
      nameTextStyle: { color: c.muted },
      axisLabel: { color: c.muted },
      splitLine: { lineStyle: { color: c.splitLine } },
    },
    series: [
      {
        name: '笔记数',
        type: 'bar',
        barWidth: 28,
        itemStyle: { color: c.primary, borderRadius: [6, 6, 0, 0] },
        data: courseStats.map((item) => item.noteCount),
      },
    ],
  }
})

const timelineChartOption = computed<EChartsCoreOption>(() => {
  const series = buildTimelineSeries(timelinePoints.value)
  const c = chartPalette.value
  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: c.tooltipBg,
      borderColor: c.border,
      textStyle: { color: c.heading },
    },
    legend: { top: 0, textStyle: { color: c.muted } },
    grid: { left: 40, right: 24, top: 36, bottom: 48 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: series.dates,
      axisLabel: { interval: 'auto', color: c.muted },
      axisLine: { lineStyle: { color: c.border } },
    },
    yAxis: {
      type: 'value',
      name: '日新增',
      nameTextStyle: { color: c.muted },
      axisLabel: { color: c.muted },
      splitLine: { lineStyle: { color: c.splitLine } },
    },
    series: [
      {
        name: '新增用户',
        type: 'line',
        smooth: true,
        showSymbol: false,
        itemStyle: { color: c.primary },
        data: series.newUsers,
      },
      {
        name: '新增笔记',
        type: 'line',
        smooth: true,
        showSymbol: false,
        itemStyle: { color: c.secondary },
        data: series.newNotes,
      },
      {
        name: '新增评论',
        type: 'line',
        smooth: true,
        showSymbol: false,
        itemStyle: { color: c.tertiary },
        data: series.newComments,
      },
    ],
  }
})

const topUserChartOption = computed<EChartsCoreOption>(() => {
  const series = buildTopUserSeries(topUsers.value)
  const c = chartPalette.value
  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: c.tooltipBg,
      borderColor: c.border,
      textStyle: { color: c.heading },
      axisPointer: { type: 'shadow' },
    },
    legend: { top: 0, textStyle: { color: c.muted } },
    grid: { left: 88, right: 24, top: 36, bottom: 32 },
    xAxis: {
      type: 'value',
      axisLabel: { color: c.muted },
      splitLine: { lineStyle: { color: c.splitLine } },
    },
    yAxis: {
      type: 'category',
      axisLabel: { color: c.muted },
      axisLine: { lineStyle: { color: c.border } },
      data: [...series.usernames].reverse(),
    },
    series: [
      {
        name: '笔记数',
        type: 'bar',
        stack: 'total',
        itemStyle: { color: c.primary, borderRadius: [0, 0, 0, 0] },
        data: [...series.noteCounts].reverse(),
      },
      {
        name: '评论数',
        type: 'bar',
        stack: 'total',
        itemStyle: { color: c.tertiary, borderRadius: [0, 6, 6, 0] },
        data: [...series.commentCounts].reverse(),
      },
    ],
  }
})

const contentHealthDisplay = computed(() => buildContentHealthDisplay(contentHealth.value))

const isAnyError = computed(
  () =>
    !!errorOverview.value ||
    !!errorTimeline.value ||
    !!errorTopUsers.value ||
    !!errorContentHealth.value,
)

const aggregatedErrorMessage = computed(() => {
  const parts: string[] = []
  if (errorOverview.value) parts.push(`概览：${errorOverview.value}`)
  if (errorTimeline.value) parts.push(`趋势：${errorTimeline.value}`)
  if (errorTopUsers.value) parts.push(`Top 用户：${errorTopUsers.value}`)
  if (errorContentHealth.value) parts.push(`健康度：${errorContentHealth.value}`)
  return parts.join(' · ')
})

async function loadOverview() {
  loadingOverview.value = true
  errorOverview.value = ''
  try {
    stats.value = await getAdminStats()
  } catch (error) {
    stats.value = null
    errorOverview.value = extractErrorMessage(error)
  } finally {
    loadingOverview.value = false
  }
}

async function loadTimeline() {
  loadingTimeline.value = true
  errorTimeline.value = ''
  try {
    timelinePoints.value = await getAdminStatsTimeline(timelineRange.value)
  } catch (error) {
    timelinePoints.value = []
    errorTimeline.value = extractErrorMessage(error)
  } finally {
    loadingTimeline.value = false
  }
}

async function loadTopUsers() {
  loadingTopUsers.value = true
  errorTopUsers.value = ''
  try {
    topUsers.value = await getAdminStatsTopUsers(TOP_USER_LIMIT)
  } catch (error) {
    topUsers.value = []
    errorTopUsers.value = extractErrorMessage(error)
  } finally {
    loadingTopUsers.value = false
  }
}

async function loadContentHealth() {
  loadingContentHealth.value = true
  errorContentHealth.value = ''
  try {
    contentHealth.value = await getAdminStatsContentHealth()
  } catch (error) {
    contentHealth.value = null
    errorContentHealth.value = extractErrorMessage(error)
  } finally {
    loadingContentHealth.value = false
  }
}

async function refreshAll() {
  await Promise.all([loadOverview(), loadTimeline(), loadTopUsers(), loadContentHealth()])
}

function handleTimelineRangeChange(value: string | number | boolean | undefined) {
  const next = Number(value) as AdminTimelineRange
  if (!TIMELINE_RANGES.includes(next)) {
    return
  }
  timelineRange.value = next
  void loadTimeline()
}

onMounted(() => {
  void refreshAll()
})
</script>

<template>
  <section class="admin-dashboard">
    <header class="dashboard-header">
      <div>
        <h2 class="dashboard-title">数据概览</h2>
        <p class="dashboard-subtitle">平台内容规模与活跃情况</p>
      </div>
      <el-button
        :loading="loadingOverview || loadingTimeline || loadingTopUsers || loadingContentHealth"
        @click="refreshAll"
      >
        刷新数据
      </el-button>
    </header>

    <el-alert v-if="isAnyError" type="error" show-icon :closable="false">
      <template #title>
        <div class="alert-row">
          <span>{{ aggregatedErrorMessage }}</span>
          <el-button size="small" type="primary" plain @click="refreshAll">重新加载</el-button>
        </div>
      </template>
    </el-alert>

    <section v-if="stats" class="stats-grid">
      <el-card v-for="card in overviewCards" :key="card.label" shadow="never" class="stats-card">
        <div class="stats-label">{{ card.label }}</div>
        <div class="stats-value tabular-nums">{{ card.value }}</div>
      </el-card>
    </section>

    <el-card shadow="never" class="chart-card">
      <template #header>
        <div class="chart-header">
          <div>
            <span>内容增长趋势</span>
            <span class="chart-subtitle tabular-nums">
              最近 {{ timelineRange }} 天每日新增用户 / 笔记 / 评论
            </span>
          </div>
          <el-radio-group
            :model-value="timelineRange"
            size="small"
            @update:model-value="handleTimelineRangeChange"
          >
            <el-radio-button v-for="r in TIMELINE_RANGES" :key="r" :value="r">
              {{ r }} 天
            </el-radio-button>
          </el-radio-group>
        </div>
      </template>

      <el-empty
        v-if="!loadingTimeline && !errorTimeline && timelinePoints.length === 0"
        description="暂无统计数据"
      />
      <BaseChart v-else :option="timelineChartOption" :loading="loadingTimeline" height="320px" />
    </el-card>

    <section class="dual-grid">
      <el-card shadow="never" class="chart-card">
        <template #header>
          <div class="chart-header">
            <span>Top 活跃用户</span>
            <span class="chart-subtitle">按笔记 × 3 + 评论加权排序</span>
          </div>
        </template>

        <el-empty
          v-if="!loadingTopUsers && !errorTopUsers && topUsers.length === 0"
          description="暂无活跃用户"
        />
        <BaseChart v-else :option="topUserChartOption" :loading="loadingTopUsers" height="320px" />
      </el-card>

      <el-card shadow="never" class="chart-card">
        <template #header>
          <div class="chart-header">
            <span>课程笔记分布</span>
            <span class="chart-subtitle">按笔记数量展示前 8 门课程</span>
          </div>
        </template>

        <el-empty
          v-if="!loadingOverview && !errorOverview && (!stats || !stats.topCourses.length)"
          description="暂无统计数据"
        />
        <BaseChart v-else :option="courseChartOption" :loading="loadingOverview" height="320px" />
      </el-card>
    </section>

    <el-card shadow="never" class="chart-card">
      <template #header>
        <div class="chart-header">
          <span>内容健康度</span>
          <span class="chart-subtitle">评论密度、平均浏览、近 30 天活跃占比</span>
        </div>
      </template>

      <el-empty
        v-if="!loadingContentHealth && !errorContentHealth && !contentHealth"
        description="暂无统计数据"
      />
      <section v-else v-loading="loadingContentHealth" class="health-strip">
        <div class="health-cell">
          <div class="health-label">每篇笔记评论数</div>
          <div class="health-value tabular-nums">{{ contentHealthDisplay.commentsPerNote }}</div>
        </div>
        <div class="health-cell">
          <div class="health-label">每篇笔记平均浏览</div>
          <div class="health-value tabular-nums">{{ contentHealthDisplay.avgViewsPerNote }}</div>
        </div>
        <div class="health-cell">
          <div class="health-label">近 30 天活跃用户占比</div>
          <div class="health-value tabular-nums">{{ contentHealthDisplay.activeUserRatioPercent }}%</div>
        </div>
      </section>
    </el-card>
  </section>
</template>

<style scoped>
.admin-dashboard {
  display: grid;
  gap: 16px;
}

.dashboard-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.dashboard-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--app-heading);
}

.dashboard-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--app-muted);
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.stats-card {
  border-radius: var(--radius-md);
  border-color: var(--app-border);
}

.stats-label {
  color: var(--app-muted);
  font-size: 13px;
  margin-bottom: 8px;
}

.stats-value {
  color: var(--app-heading);
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
}

.chart-card {
  border-radius: var(--radius-md);
  border-color: var(--app-border);
}

.chart-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--app-heading);
  font-size: 15px;
  font-weight: 600;
}

.chart-subtitle {
  color: var(--app-muted);
  font-size: 13px;
  font-weight: 400;
  margin-left: 8px;
}

.dual-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.health-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.health-cell {
  padding: 8px 20px;
  border-right: 1px solid var(--app-border-soft);
}

.health-cell:first-child {
  padding-left: 0;
}

.health-cell:last-child {
  border-right: 0;
}

.health-label {
  color: var(--app-muted);
  font-size: 13px;
  margin-bottom: 10px;
}

.health-value {
  color: var(--app-heading);
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
}

@media (max-width: 1120px) {
  .dual-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .chart-header,
  .dashboard-header {
    flex-direction: column;
    align-items: flex-start;
  }

  .chart-subtitle {
    margin-left: 0;
    display: block;
    margin-top: 2px;
  }
}

@media (max-width: 767px) {
  .stats-grid,
  .health-strip {
    grid-template-columns: 1fr;
  }

  .health-cell {
    padding: 12px 0;
    border-right: 0;
    border-bottom: 1px solid var(--app-border-soft);
  }

  .health-cell:last-child {
    border-bottom: 0;
  }
}
</style>
