<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { EChartsCoreOption } from 'echarts/core'
import BaseChart from '@/components/BaseChart.vue'
import {
  getAdminStats,
  getAdminStatsContentHealth,
  getAdminStatsTimeline,
  getAdminStatsTopUsers,
} from '@/api/admin'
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

const courseChartOption = computed<EChartsCoreOption>(() => {
  const courseStats = stats.value?.topCourses ?? []
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 36, right: 24, top: 32, bottom: 48 },
    xAxis: {
      type: 'category',
      axisLabel: { interval: 0, rotate: 20 },
      data: courseStats.map((item) => item.courseName),
    },
    yAxis: { type: 'value', name: '笔记数' },
    series: [
      {
        name: '笔记数',
        type: 'bar',
        barWidth: 28,
        itemStyle: { color: '#409eff', borderRadius: [6, 6, 0, 0] },
        data: courseStats.map((item) => item.noteCount),
      },
    ],
  }
})

const timelineChartOption = computed<EChartsCoreOption>(() => {
  const series = buildTimelineSeries(timelinePoints.value)
  return {
    tooltip: { trigger: 'axis' },
    legend: { top: 0 },
    grid: { left: 36, right: 24, top: 36, bottom: 48 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: series.dates,
      axisLabel: { interval: 'auto' },
    },
    yAxis: { type: 'value', name: '日新增' },
    series: [
      {
        name: '新增用户',
        type: 'line',
        smooth: true,
        showSymbol: false,
        itemStyle: { color: '#409eff' },
        data: series.newUsers,
      },
      {
        name: '新增笔记',
        type: 'line',
        smooth: true,
        showSymbol: false,
        itemStyle: { color: '#67c23a' },
        data: series.newNotes,
      },
      {
        name: '新增评论',
        type: 'line',
        smooth: true,
        showSymbol: false,
        itemStyle: { color: '#e6a23c' },
        data: series.newComments,
      },
    ],
  }
})

const topUserChartOption = computed<EChartsCoreOption>(() => {
  const series = buildTopUserSeries(topUsers.value)
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { top: 0 },
    grid: { left: 80, right: 24, top: 36, bottom: 32 },
    xAxis: { type: 'value' },
    yAxis: {
      type: 'category',
      // 反向：score 最高的用户显示在最上方
      data: [...series.usernames].reverse(),
    },
    series: [
      {
        name: '笔记数',
        type: 'bar',
        stack: 'total',
        itemStyle: { color: '#409eff', borderRadius: [0, 0, 0, 0] },
        data: [...series.noteCounts].reverse(),
      },
      {
        name: '评论数',
        type: 'bar',
        stack: 'total',
        itemStyle: { color: '#e6a23c' },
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
      <el-button :loading="loadingOverview || loadingTimeline || loadingTopUsers || loadingContentHealth" @click="refreshAll">
        刷新数据
      </el-button>
    </header>

    <el-alert
      v-if="isAnyError"
      :title="aggregatedErrorMessage"
      type="error"
      show-icon
      :closable="false"
    />

    <!-- KPI 卡片区 -->
    <section v-if="stats" class="stats-grid">
      <el-card v-for="card in overviewCards" :key="card.label" shadow="never" class="stats-card">
        <div class="stats-label">{{ card.label }}</div>
        <div class="stats-value">{{ card.value }}</div>
      </el-card>
    </section>

    <!-- 内容增长趋势 -->
    <el-card shadow="never" class="chart-card">
      <template #header>
        <div class="chart-header">
          <div>
            <span>内容增长趋势</span>
            <span class="chart-subtitle">最近 {{ timelineRange }} 天每日新增用户 / 笔记 / 评论</span>
          </div>
          <el-radio-group
            :model-value="timelineRange"
            size="small"
            @update:model-value="handleTimelineRangeChange"
          >
            <el-radio-button v-for="r in TIMELINE_RANGES" :key="r" :value="r">{{ r }} 天</el-radio-button>
          </el-radio-group>
        </div>
      </template>

      <el-empty
        v-if="!loadingTimeline && !errorTimeline && timelinePoints.length === 0"
        description="暂无统计数据"
      />
      <BaseChart v-else :option="timelineChartOption" :loading="loadingTimeline" height="320px" />
    </el-card>

    <!-- Top 活跃用户 + 课程笔记分布 -->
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

    <!-- 内容健康度 -->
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
      <section v-else class="health-grid" v-loading="loadingContentHealth">
        <div class="health-card">
          <div class="health-label">每篇笔记评论数</div>
          <div class="health-value">{{ contentHealthDisplay.commentsPerNote }}</div>
        </div>
        <div class="health-card">
          <div class="health-label">每篇笔记平均浏览</div>
          <div class="health-value">{{ contentHealthDisplay.avgViewsPerNote }}</div>
        </div>
        <div class="health-card">
          <div class="health-label">近 30 天活跃用户占比</div>
          <div class="health-value">{{ contentHealthDisplay.activeUserRatioPercent }}%</div>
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
  font-weight: 700;
  color: #172026;
}

.dashboard-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: #909399;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.stats-card {
  border-radius: 8px;
}

.stats-label {
  color: #909399;
  font-size: 13px;
  margin-bottom: 10px;
}

.stats-value {
  color: #172026;
  font-size: 28px;
  font-weight: 700;
  line-height: 1;
}

.chart-card {
  border-radius: 8px;
}

.chart-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: #172026;
  font-weight: 600;
}

.chart-subtitle {
  color: #909399;
  font-size: 13px;
  font-weight: 400;
  margin-left: 8px;
}

.dual-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.health-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.health-card {
  background: #f7f9fc;
  border-radius: 8px;
  padding: 20px 24px;
}

.health-label {
  color: #909399;
  font-size: 13px;
  margin-bottom: 12px;
}

.health-value {
  color: #172026;
  font-size: 28px;
  font-weight: 700;
  line-height: 1;
}

@media (max-width: 1100px) {
  .dual-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .health-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .chart-header {
    flex-direction: column;
    align-items: flex-start;
  }
  .dashboard-header {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media (max-width: 560px) {
  .stats-grid,
  .health-grid {
    grid-template-columns: 1fr;
  }
}
</style>
