<template>
  <picker
    mode="selector"
    :range="pickerLabels"
    :value="selectedIndex"
    :disabled="disabled || options.length === 0"
    @change="handlePickerChange"
  >
    <view :class="pickerTriggerClass">
      <text class="min-w-0 flex-1 truncate text-sm font-medium text-ink">
        {{ currentLabel }}
      </text>
      <view class="flex shrink-0 flex-row items-center gap-1">
        <text class="text-xs text-subtle">切换课程</text>
        <image src="/static/icons/chevron-right.png" mode="aspectFit" class="h-4 w-4 shrink-0" />
      </view>
    </view>
  </picker>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MyNoteCourseOption } from '@/types/user'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  options: MyNoteCourseOption[]
  selectedCourseId: number | null
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
})

const emit = defineEmits<{
  change: [courseId: number | null]
}>()

const pickerLabels = computed(() =>
  props.options.map((item) => `${item.courseName} (${item.count})`),
)

const selectedIndex = computed(() => {
  const matched = props.options.findIndex((item) => item.courseId === props.selectedCourseId)
  return matched >= 0 ? matched : 0
})

const currentLabel = computed(() => pickerLabels.value[selectedIndex.value] ?? '全部课程 (0)')
const pickerTriggerClass = computed(() => {
  const base =
    'flex min-h-[88rpx] flex-row items-center justify-between gap-3 rounded-xl border border-line-warm bg-surface px-4'
  return `${base} ${props.disabled ? 'opacity-60' : 'active:opacity-80'}`
})

function handlePickerChange(event: { detail?: { value?: unknown } }): void {
  if (props.disabled || props.options.length === 0) {
    return
  }
  const index = Number(event?.detail?.value)
  if (!Number.isInteger(index) || index < 0 || index >= props.options.length) {
    return
  }
  const selected = props.options[index]
  if (selected) {
    emit('change', selected.courseId)
  }
}
</script>
