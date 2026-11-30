<template>
  <AppCard padding="md">
    <view class="flex flex-row items-center justify-between gap-3">
      <view class="flex min-w-0 flex-1 flex-col gap-0.5">
        <text class="truncate text-sm font-medium text-ink">@{{ username || '已登录同学' }}</text>
        <text class="truncate text-xs text-subtle">
          {{ email ? `当前绑定邮箱：${email}` : '暂未绑定邮箱' }}
        </text>
      </view>
      <AppTag v-if="email" variant="sand" size="sm" custom-class="shrink-0">已绑定邮箱</AppTag>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import AppCard from '@/components/AppCard.vue'
import AppTag from '@/components/AppTag.vue'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  username: string
  email: string
}

defineProps<Props>()
</script>
