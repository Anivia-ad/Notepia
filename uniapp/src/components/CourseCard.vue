<template>
  <AppCard
    padding="md"
    :interactive="true"
    :custom-class="customClass"
    @click="emit('select', course)"
  >
    <view class="flex min-h-[112rpx] flex-col justify-between gap-3">
      <view class="line-clamp-2 text-base font-medium leading-snug text-ink">
        <text>{{ course.name }}</text>
      </view>
      <view class="flex flex-row flex-wrap items-center justify-between gap-2">
        <AppTag variant="sand" size="sm">{{ departmentLabel }}</AppTag>
        <view class="flex shrink-0 flex-row items-center gap-0.5">
          <text class="text-xs font-medium text-brand">查看笔记</text>
          <image src="/static/icons/chevron-right.png" mode="aspectFit" class="h-3.5 w-3.5" />
        </view>
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppCard from '@/components/AppCard.vue'
import AppTag from '@/components/AppTag.vue'
import type { Course } from '@/types/course'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  course: Course
  customClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  customClass: '',
})

const emit = defineEmits<{
  select: [course: Course]
}>()

const departmentLabel = computed(() => props.course.department?.trim() || '未分类院系')
</script>
