<template>
  <view
    class="flex min-h-screen flex-col gap-4 bg-canvas px-4 pb-[calc(32rpx+env(safe-area-inset-bottom))] pt-4 text-ink"
  >
    <view class="flex flex-col gap-1">
      <AppTag variant="sand" size="sm" custom-class="self-start">学习沉淀</AppTag>
      <text class="text-[40rpx] font-medium leading-[1.25] text-ink">课程统计图表</text>
      <text class="text-sm leading-relaxed text-muted">
        基于你发布的所有课程笔记汇总分享数量与浏览表现
      </text>
    </view>

    <view v-if="needsLogin" class="flex flex-col gap-3">
      <AppEmptyState
        title="请先登录后再查看"
        description="登录后可按课程维度查看你的笔记分享篇数与浏览表现。"
        action-text="去登录"
        @action="handleRequestLogin"
      />
      <view class="flex items-center justify-center">
        <view
          class="inline-flex min-h-[88rpx] items-center justify-center px-4 text-sm text-muted active:opacity-80"
          @tap="handleGoBack"
        >
          <text>返回个人中心</text>
        </view>
      </view>
    </view>

    <view v-else-if="loading && !initialized" class="flex flex-col gap-4">
      <AppCard padding="md">
        <view class="grid grid-cols-3 gap-2">
          <view class="h-[136rpx] rounded-lg bg-surface-sand" />
          <view class="h-[136rpx] rounded-lg bg-surface-sand" />
          <view class="h-[136rpx] rounded-lg bg-surface-sand" />
        </view>
      </AppCard>
      <view class="h-[104rpx] w-full rounded-xl bg-surface-sand" />
      <AppCard padding="md">
        <view class="h-[460rpx] w-full rounded-xl bg-surface-sand" />
      </AppCard>
    </view>

    <AppEmptyState
      v-else-if="error"
      title="课程统计加载失败"
      :description="error"
      action-text="重新加载"
      @action="handleRetry"
    />

    <AppEmptyState
      v-else-if="isEmpty"
      title="暂无课程统计数据"
      description="发布第一篇课程笔记后，这里会自动为你生成各学科的分享与浏览统计。"
      action-text="去写第一篇笔记"
      @action="goToCreateNote"
    />

    <template v-else-if="courseStats.length > 0">
      <CourseStatsSummaryRow
        :course-count="courseStats.length"
        :top-viewed-course="topViewedCourse"
        :top-shared-course="topSharedCourse"
      />

      <CourseStatsMetricTabs v-model="activeMetric" />

      <CourseStatsChartCard ref="chartCardRef" :stats="activeSortedStats" :metric="activeMetric" />

      <CourseRankingList :stats="activeSortedStats" :metric="activeMetric" />
    </template>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import AppCard from '@/components/AppCard.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppTag from '@/components/AppTag.vue'
import CourseRankingList from './components/CourseRankingList.vue'
import CourseStatsChartCard from './components/CourseStatsChartCard.vue'
import CourseStatsMetricTabs from './components/CourseStatsMetricTabs.vue'
import CourseStatsSummaryRow from './components/CourseStatsSummaryRow.vue'
import { useCourseStatsPage } from './composables/useCourseStatsPage'

interface ChartCardExpose {
  stopChartAnimation: () => void
}

const chartCardRef = ref<ChartCardExpose | null>(null)

const {
  needsLogin,
  loading,
  error,
  initialized,
  activeMetric,
  courseStats,
  activeSortedStats,
  topViewedCourse,
  topSharedCourse,
  isEmpty,
  handleLoad,
  handleShow,
  handleUnload,
  handleRetry,
  handleRequestLogin,
  handleGoBack,
  goToCreateNote,
} = useCourseStatsPage()

onLoad(() => {
  handleLoad()
})

onShow(() => {
  handleShow()
})

onUnload(() => {
  chartCardRef.value?.stopChartAnimation()
  handleUnload()
})
</script>
