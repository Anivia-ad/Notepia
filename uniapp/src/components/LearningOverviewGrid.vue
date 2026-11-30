<template>
  <AppCard padding="md">
    <view class="flex flex-col gap-3">
      <view class="flex flex-row items-center justify-between gap-2">
        <text class="text-base font-medium text-ink">学习概览</text>
        <view
          class="inline-flex min-h-[88rpx] items-center px-2 text-xs font-medium text-brand active:opacity-80"
          @tap="emit('viewStats')"
        >
          <text>查看图表 →</text>
        </view>
      </view>

      <view v-if="loading && !hasData" class="grid grid-cols-2 gap-3">
        <view class="h-[136rpx] rounded-lg bg-surface-sand" />
        <view class="h-[136rpx] rounded-lg bg-surface-sand" />
      </view>

      <view v-else class="grid grid-cols-2 gap-3">
        <view class="flex flex-col gap-1 rounded-lg bg-canvas p-3.5">
          <text
            class="text-[44rpx] font-medium tabular-nums leading-[1.15] tracking-[-0.02em] text-ink"
          >
            {{ notesDisplay }}
          </text>
          <text class="text-xs text-muted">已分享笔记</text>
        </view>
        <view class="flex flex-col gap-1 rounded-lg bg-canvas p-3.5">
          <text
            class="text-[44rpx] font-medium tabular-nums leading-[1.15] tracking-[-0.02em] text-ink"
          >
            {{ viewsDisplay }}
          </text>
          <text class="text-xs text-muted">累计浏览量</text>
        </view>
      </view>

      <view
        v-if="error"
        class="flex flex-row items-center justify-between gap-2 rounded-xl border border-line-warm bg-canvas px-3 py-1"
      >
        <text class="min-w-0 flex-1 text-xs text-muted">{{ error }}</text>
        <view
          class="inline-flex min-h-[88rpx] shrink-0 items-center px-2 text-xs font-medium text-brand active:opacity-80"
          @tap="emit('retry')"
        >
          <text>重新加载</text>
        </view>
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppCard from '@/components/AppCard.vue'
import { formatCompactNumber } from '@/utils/format'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  totalNotes: number | null
  totalViews: number | null
  loading?: boolean
  error?: string
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  error: '',
})

const emit = defineEmits<{
  viewStats: []
  retry: []
}>()

const hasData = computed(() => props.totalNotes !== null && props.totalViews !== null)
const notesDisplay = computed(() => (props.totalNotes === null ? '-' : String(props.totalNotes)))
const viewsDisplay = computed(() =>
  props.totalViews === null ? '-' : formatCompactNumber(props.totalViews),
)
</script>
