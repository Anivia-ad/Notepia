<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { EChartsCoreOption } from 'echarts/core'
import BaseChart from '@/components/BaseChart.vue'
import { getAdminStats } from '@/api/admin'
import type { AdminStats } from '@/types/admin'

const loading = ref(false)
const errorMessage = ref('')
const stats = ref<AdminStats | null>(null)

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
    tooltip: {
      trigger: 'axis',
    },
    grid: {
      left: 36,
      right: 24,
      top: 32,
      bottom: 48,
    },
    xAxis: {
      type: 'category',
      axisLabel: {
        interval: 0,
        rotate: 20,
      },
      data: courseStats.map((item) => item.courseName),
    },
    yAxis: {
      type: 'value',
      name: '笔记数',
    },
    series: [
      {
        name: '笔记数',
        type: 'bar',
        barWidth: 28,
        itemStyle: {
          color: '#409eff',
          borderRadius: [6, 6, 0, 0],
        },
        data: courseStats.map((item) => item.noteCount),
      },
    ],
  }
})

async function loadStats() {
  loading.value = true
  errorMessage.value = ''

  try {
    stats.value = await getAdminStats()
  } catch (error) {
    stats.value = null
    errorMessage.value = error instanceof Error ? error.message : '统计数据加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadStats()
})
</script>

<template>
  <section class="admin-dashboard">
    <el-alert v-if="errorMessage" :title="errorMessage" type="error" show-icon :closable="false" />

    <section v-if="stats" class="stats-grid">
      <el-card v-for="card in overviewCards" :key="card.label" shadow="never" class="stats-card">
        <div class="stats-label">{{ card.label }}</div>
        <div class="stats-value">{{ card.value }}</div>
      </el-card>
    </section>

    <el-card shadow="never" class="chart-card">
      <template #header>
        <div class="chart-header">
          <span>课程笔记分布</span>
          <span class="chart-subtitle">按笔记数量展示前 8 门课程</span>
        </div>
      </template>

      <el-empty
        v-if="!loading && !errorMessage && (!stats || !stats.topCourses.length)"
        description="暂无统计数据"
      />

      <BaseChart v-else :option="courseChartOption" :loading="loading" height="360px" />
    </el-card>
  </section>
</template>

<style scoped>
.admin-dashboard {
  display: grid;
  gap: 16px;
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
}

@media (max-width: 900px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .chart-header {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media (max-width: 560px) {
  .stats-grid {
    grid-template-columns: 1fr;
  }
}
</style>
