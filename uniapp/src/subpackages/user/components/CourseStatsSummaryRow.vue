<template>
  <AppCard padding="md">
    <view class="grid grid-cols-3 gap-2">
      <view class="flex flex-col gap-1 rounded-lg bg-canvas p-3">
        <text class="text-xs text-muted">涉及课程</text>
        <text
          class="text-[44rpx] font-medium tabular-nums leading-[1.15] tracking-[-0.02em] text-ink"
        >
          {{ courseCount }}
        </text>
        <text class="text-xs text-subtle">门课程</text>
      </view>

      <view class="flex flex-col gap-1 rounded-lg bg-canvas p-3">
        <text class="text-xs text-muted">最高课程浏览</text>
        <text
          class="text-[44rpx] font-medium tabular-nums leading-[1.15] tracking-[-0.02em] text-ink"
        >
          {{ topViewedValue }}
        </text>
        <text class="line-clamp-1 text-xs text-subtle">
          {{ topViewedName }}
        </text>
      </view>

      <view class="flex flex-col gap-1 rounded-lg bg-canvas p-3">
        <text class="text-xs text-muted">最多笔记课程</text>
        <text
          class="text-[44rpx] font-medium tabular-nums leading-[1.15] tracking-[-0.02em] text-brand"
        >
          {{ topSharedValue }}
        </text>
        <text class="line-clamp-1 text-xs text-subtle">
          {{ topSharedName }}
        </text>
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppCard from '@/components/AppCard.vue'
import type { CourseStatItem } from '@/utils/courseStats'
import { formatCompactNumber } from '@/utils/format'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  courseCount: number
  topViewedCourse: CourseStatItem | null
  topSharedCourse: CourseStatItem | null
}

const props = defineProps<Props>()

const topViewedValue = computed(() =>
  props.topViewedCourse ? formatCompactNumber(props.topViewedCourse.totalViews) : '0',
)
const topViewedName = computed(() => props.topViewedCourse?.courseName || '暂无课程')
const topSharedValue = computed(() => String(props.topSharedCourse?.noteCount ?? 0))
const topSharedName = computed(() => props.topSharedCourse?.courseName || '暂无课程')
</script>
