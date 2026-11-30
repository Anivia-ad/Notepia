<template>
  <AppCard padding="md">
    <view class="flex flex-col gap-3">
      <view class="flex flex-row items-center justify-between gap-2">
        <text class="text-[34rpx] font-medium leading-[1.3] text-ink">课程表现排行</text>
        <text class="text-xs tabular-nums text-subtle">共 {{ stats.length }} 门课程</text>
      </view>

      <view class="flex flex-col">
        <template v-for="(item, index) in stats" :key="item.courseId">
          <view v-if="index > 0" class="h-[1px] bg-line" />

          <view class="flex min-h-[88rpx] flex-row items-center justify-between gap-3 py-2.5">
            <view class="flex min-w-0 flex-1 flex-row items-center gap-3">
              <view :class="rankBadgeClass(index)">
                <text>{{ index + 1 }}</text>
              </view>

              <view class="flex min-w-0 flex-1 flex-col gap-0.5">
                <text class="break-words text-sm font-medium text-ink">
                  {{ item.courseName }}
                </text>
                <text class="text-xs tabular-nums text-subtle">
                  {{ item.noteCount }} 篇 · {{ formatCompactNumber(item.totalViews) }} 次浏览
                </text>
              </view>
            </view>

            <view class="flex shrink-0 flex-row items-baseline gap-1">
              <text class="text-base font-medium tabular-nums text-ink">
                {{ primaryValue(item) }}
              </text>
              <text class="text-xs text-subtle">{{ unitText }}</text>
            </view>
          </view>
        </template>
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppCard from '@/components/AppCard.vue'
import type { CourseStatItem } from '@/utils/courseStats'
import { formatCompactNumber } from '@/utils/format'
import type { CourseStatsMetric } from '../utils/chartTheme'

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

const unitText = computed(() => (props.metric === 'share' ? '篇' : '次'))

function primaryValue(item: CourseStatItem): string {
  return props.metric === 'share' ? String(item.noteCount) : formatCompactNumber(item.totalViews)
}

function rankBadgeClass(index: number): string {
  const base =
    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums'
  const tone = index === 0 ? 'bg-brand text-surface' : 'bg-surface-sand text-ink-charcoal'
  return `${base} ${tone}`
}
</script>
