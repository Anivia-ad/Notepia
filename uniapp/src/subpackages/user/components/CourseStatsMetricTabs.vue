<template>
  <view class="flex flex-row gap-1 rounded-xl border border-line-warm bg-surface-sand p-1">
    <view :class="tabItemClass(modelValue === 'share')" @tap="emit('update:modelValue', 'share')">
      <text>按分享篇数</text>
    </view>
    <view :class="tabItemClass(modelValue === 'views')" @tap="emit('update:modelValue', 'views')">
      <text>按总浏览量</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { CourseStatsMetric } from '../utils/chartTheme'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  modelValue: CourseStatsMetric
}

defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: CourseStatsMetric]
}>()

function tabItemClass(active: boolean): string {
  const base =
    'flex min-h-[88rpx] flex-1 items-center justify-center rounded-lg text-sm transition-opacity'
  return active
    ? `${base} border border-line-warm bg-surface font-medium text-ink`
    : `${base} text-ink-charcoal active:opacity-80`
}
</script>
