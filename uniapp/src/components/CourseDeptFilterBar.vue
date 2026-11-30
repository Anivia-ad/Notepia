<template>
  <scroll-view
    scroll-x
    scroll-with-animation
    :scroll-into-view="scrollIntoViewId"
    :show-scrollbar="false"
    class="w-full whitespace-nowrap"
  >
    <view class="inline-flex flex-row items-center gap-2 py-0.5">
      <view
        :id="`${idPrefix}all`"
        :class="pillClass(selectedDepartment === null)"
        @tap="emit('select', null)"
      >
        <text>全部</text>
        <text class="ml-1 text-xs opacity-80">{{ totalCount }}</text>
      </view>
      <view
        v-for="(option, index) in options"
        :id="`${idPrefix}${index}`"
        :key="option.name"
        :class="pillClass(selectedDepartment === option.name)"
        @tap="emit('select', option.name)"
      >
        <text>{{ option.shortName }}</text>
        <text class="ml-1 text-xs opacity-80">{{ option.count }}</text>
      </view>
    </view>
  </scroll-view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DepartmentFilterOption } from '@/utils/courseDiscovery'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  options: DepartmentFilterOption[]
  selectedDepartment: string | null
  totalCount: number
  idPrefix?: string
}

const props = withDefaults(defineProps<Props>(), {
  idPrefix: 'dept-pill-',
})

const emit = defineEmits<{
  select: [department: string | null]
}>()

const scrollIntoViewId = computed(() => {
  if (props.selectedDepartment === null) {
    return `${props.idPrefix}all`
  }
  const idx = props.options.findIndex((item) => item.name === props.selectedDepartment)
  return idx >= 0 ? `${props.idPrefix}${idx}` : `${props.idPrefix}all`
})

function pillClass(active: boolean): string {
  const base =
    'inline-flex min-h-[72rpx] shrink-0 items-center justify-center rounded-full border px-3 text-xs font-medium active:opacity-80'
  return active
    ? `${base} border-brand bg-brand text-surface`
    : `${base} border-line-warm bg-surface text-ink-charcoal`
}
</script>
