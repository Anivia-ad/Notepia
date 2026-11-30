<template>
  <view :class="cardClasses" @tap="emit('select', course)">
    <view class="flex min-w-0 flex-1 flex-col gap-1">
      <view class="truncate text-base font-medium leading-snug text-ink">
        <text
          v-for="(seg, idx) in titleSegments"
          :key="idx"
          :class="seg.matched ? 'font-medium text-brand' : ''"
        >
          {{ seg.text }}
        </text>
      </view>
      <view class="truncate text-xs text-muted">
        <text
          v-for="(seg, idx) in departmentSegments"
          :key="idx"
          :class="seg.matched ? 'font-medium text-brand' : ''"
        >
          {{ seg.text }}
        </text>
      </view>
    </view>

    <view class="flex shrink-0 flex-row items-center gap-1.5">
      <view :class="countBadgeClass">
        <text>{{ noteCount }} 篇</text>
      </view>
      <image src="/static/icons/chevron-right.png" mode="aspectFit" class="h-3.5 w-3.5 shrink-0" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Course } from '@/types/course'
import {
  formatDepartmentLabel,
  getCourseNoteCount,
  splitHighlightSegments,
} from '@/utils/courseDiscovery'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  course: Course
  highlightQuery?: string
  customClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  highlightQuery: '',
  customClass: '',
})

const emit = defineEmits<{
  select: [course: Course]
}>()

const cardClasses = computed(() => [
  'flex min-h-[116rpx] w-full flex-row items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 active:opacity-80',
  props.customClass,
])

const departmentLabel = computed(() => formatDepartmentLabel(props.course.department))
const noteCount = computed(() => getCourseNoteCount(props.course))

const titleSegments = computed(() =>
  splitHighlightSegments(props.course.name, props.highlightQuery),
)
const departmentSegments = computed(() =>
  splitHighlightSegments(departmentLabel.value, props.highlightQuery),
)

const countBadgeClass = computed(() => {
  const base = 'inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-xs'
  return noteCount.value > 0
    ? `${base} bg-brand-tint font-medium text-brand`
    : `${base} border border-line-warm text-subtle`
})
</script>
