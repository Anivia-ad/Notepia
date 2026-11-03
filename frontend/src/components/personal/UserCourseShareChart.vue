<template>
  <section class="detail-panel">
    <div class="detail-header">
      <div>
        <p class="detail-eyebrow">课程数据纵览</p>
        <h2>按课程拆解分享和浏览表现</h2>
      </div>

      <div v-if="courseStats.length > 0" class="detail-summary">
        <article class="summary-card">
          <span class="summary-label">涉及课程</span>
          <strong>{{ courseStats.length }}</strong>
          <small>当前有内容沉淀的课程数</small>
        </article>
        <article class="summary-card">
          <span class="summary-label">最高课程浏览量</span>
          <strong>{{ topViewedCourse?.totalViews ?? 0 }}</strong>
          <small>{{ topViewedCourse?.courseName ?? '暂无课程数据' }}</small>
        </article>
        <article class="summary-card">
          <span class="summary-label">单课程最多笔记</span>
          <strong>{{ topSharedCourse?.noteCount ?? 0 }}</strong>
          <small>{{ topSharedCourse?.courseName ?? '暂无课程数据' }}</small>
        </article>
      </div>
    </div>

    <el-empty
      v-if="!loading && courseStats.length === 0"
      description="暂无笔记数据，暂时无法生成课程统计图表"
      :image-size="120"
    />

    <div v-else class="chart-grid">
      <article class="chart-card">
        <div class="chart-copy">
          <p class="chart-eyebrow">分享篇数</p>
          <h3>各课程笔记分享数量</h3>
        </div>
        <BaseChart :option="courseShareChartOption" :loading="loading" height="360px" />
      </article>

      <article class="chart-card">
        <div class="chart-copy">
          <p class="chart-eyebrow chart-eyebrow--gold">浏览表现</p>
          <h3>每个课程的总浏览量</h3>
        </div>
        <BaseChart :option="courseViewsChartOption" :loading="loading" height="360px" />
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { EChartsCoreOption } from 'echarts/core'
import BaseChart from '@/components/BaseChart.vue'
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

const courseShareChartOption = computed<EChartsCoreOption>(() => ({
  title: {
    text: '课程笔记分享统计',
    left: 'center',
    top: 10,
    textStyle: {
      color: '#18211f',
      fontSize: 18,
      fontWeight: 700,
    },
  },
  tooltip: {
    trigger: 'axis',
    axisPointer: {
      type: 'shadow',
    },
    formatter: (params: unknown) => {
      const item = extractTooltipDataPoint(params)
      return `${item.name}<br/>分享笔记：${item.value} 篇`
    },
  },
  grid: {
    top: 72,
    left: 48,
    right: 28,
    bottom: 96,
  },
  xAxis: {
    type: 'category',
    data: courseShareStats.value.map((item) => item.courseName),
    axisLabel: {
      interval: 0,
      rotate: 30,
      color: '#66716d',
    },
    axisLine: {
      lineStyle: {
        color: '#cfd8d3',
      },
    },
  },
  yAxis: {
    type: 'value',
    name: '笔记篇数',
    minInterval: 1,
    axisLabel: {
      color: '#66716d',
    },
    splitLine: {
      lineStyle: {
        color: '#e7eeea',
      },
    },
  },
  series: [
    {
      name: '分享篇数',
      type: 'bar',
      barWidth: 34,
      data: courseShareStats.value.map((item) => item.noteCount),
      itemStyle: {
        color: '#167d68',
        borderRadius: [8, 8, 0, 0],
      },
      emphasis: {
        itemStyle: {
          color: '#0f5f50',
        },
      },
      label: {
        show: true,
        position: 'top',
        color: '#18211f',
        fontWeight: 600,
      },
    },
  ],
}))

const courseViewsChartOption = computed<EChartsCoreOption>(() => ({
  title: {
    text: '课程累计浏览量',
    left: 'center',
    top: 10,
    textStyle: {
      color: '#18211f',
      fontSize: 18,
      fontWeight: 700,
    },
  },
  tooltip: {
    trigger: 'axis',
    axisPointer: {
      type: 'shadow',
    },
    formatter: (params: unknown) => {
      const item = extractTooltipDataPoint(params)
      return `${item.name}<br/>总浏览量：${item.value} 次`
    },
  },
  grid: {
    top: 72,
    left: 48,
    right: 28,
    bottom: 96,
  },
  xAxis: {
    type: 'category',
    data: courseViewStats.value.map((item) => item.courseName),
    axisLabel: {
      interval: 0,
      rotate: 30,
      color: '#66716d',
    },
    axisLine: {
      lineStyle: {
        color: '#cfd8d3',
      },
    },
  },
  yAxis: {
    type: 'value',
    name: '浏览量',
    minInterval: 1,
    axisLabel: {
      color: '#66716d',
    },
    splitLine: {
      lineStyle: {
        color: '#e7eeea',
      },
    },
  },
  series: [
    {
      name: '总浏览量',
      type: 'bar',
      barWidth: 34,
      data: courseViewStats.value.map((item) => item.totalViews),
      itemStyle: {
        color: '#b78a2e',
        borderRadius: [8, 8, 0, 0],
      },
      emphasis: {
        itemStyle: {
          color: '#926d20',
        },
      },
      label: {
        show: true,
        position: 'top',
        color: '#18211f',
        fontWeight: 600,
      },
    },
  ],
}))
</script>

<style scoped>
.detail-panel {
  grid-column: 1 / -1;
  padding: 28px;
  background: var(--pc-paper, #ffffff);
  border: 1px solid var(--pc-line, #dbe4df);
  border-radius: 8px;
  box-shadow: 0 12px 30px rgba(24, 33, 31, 0.06);
}

.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 20px;
}

.detail-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  min-width: min(100%, 420px);
}

.summary-card {
  padding: 14px 16px;
  background: linear-gradient(180deg, rgba(22, 125, 104, 0.08) 0%, rgba(255, 255, 255, 0.96) 100%);
  border: 1px solid rgba(22, 125, 104, 0.14);
  border-radius: 8px;
}

.summary-card strong {
  display: block;
  margin-top: 8px;
  color: var(--pc-ink, #18211f);
  font-size: 26px;
  line-height: 1.1;
}

.summary-card small {
  display: block;
  margin-top: 8px;
  color: var(--pc-muted, #66716d);
  line-height: 1.5;
}

.summary-label {
  color: var(--pc-accent-strong, #0f5f50);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.detail-eyebrow {
  margin: 0 0 8px;
  color: var(--pc-accent, #167d68);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.detail-header h2 {
  margin: 0 0 10px;
  font-size: 24px;
  line-height: 1.2;
  color: var(--pc-ink, #18211f);
}

.detail-description {
  margin: 0;
  color: var(--pc-muted, #66716d);
  line-height: 1.7;
}

.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.chart-card {
  padding: 20px;
  background: linear-gradient(180deg, rgba(238, 245, 241, 0.72) 0%, rgba(255, 255, 255, 0.98) 100%);
  border: 1px solid rgba(219, 228, 223, 0.92);
  border-radius: 8px;
}

.chart-copy {
  margin-bottom: 16px;
}

.chart-copy h3 {
  margin: 0 0 8px;
  color: var(--pc-ink, #18211f);
  font-size: 20px;
}

.chart-copy p:last-child {
  margin: 0;
  color: var(--pc-muted, #66716d);
  line-height: 1.7;
}

.chart-eyebrow {
  margin: 0 0 8px;
  color: var(--pc-accent, #167d68);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.chart-eyebrow--gold {
  color: var(--pc-gold, #b78a2e);
}

@media (max-width: 768px) {
  .detail-panel {
    padding: 18px;
  }

  .detail-header {
    flex-direction: column;
  }

  .detail-summary {
    grid-template-columns: 1fr;
    min-width: 100%;
  }

  .detail-header h2 {
    font-size: 20px;
  }

  .chart-grid {
    grid-template-columns: 1fr;
  }

  .chart-card {
    padding: 16px;
  }
}
</style>
