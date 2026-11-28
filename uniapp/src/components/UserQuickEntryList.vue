<template>
  <AppCard padding="none">
    <view class="flex flex-col">
      <view
        class="flex min-h-[88rpx] flex-row items-center justify-between gap-3 px-4 py-3 active:opacity-80"
        @tap="emit('profileEdit')"
      >
        <view class="flex min-w-0 flex-1 flex-col gap-0.5">
          <text class="text-sm font-medium text-ink">编辑个人资料</text>
          <text class="text-xs text-subtle">修改社区展示昵称与个人简介</text>
        </view>
        <image src="/static/icons/chevron-right.png" mode="aspectFit" class="h-4 w-4 shrink-0" />
      </view>

      <view class="mx-4 h-[1px] bg-line" />

      <view
        class="flex min-h-[88rpx] flex-row items-center justify-between gap-3 px-4 py-3 active:opacity-80"
        @tap="emit('security')"
      >
        <view class="flex min-w-0 flex-1 flex-col gap-0.5">
          <text class="text-sm font-medium text-ink">账号安全设置</text>
          <text class="text-xs text-subtle">修改密码、换绑邮箱与注销账号</text>
        </view>
        <image src="/static/icons/chevron-right.png" mode="aspectFit" class="h-4 w-4 shrink-0" />
      </view>

      <view class="mx-4 h-[1px] bg-line" />

      <view
        class="flex min-h-[88rpx] flex-row items-center justify-between gap-3 px-4 py-3 active:opacity-80"
        @tap="emit('stats')"
      >
        <view class="flex min-w-0 flex-1 flex-col gap-0.5">
          <text class="text-sm font-medium text-ink">课程统计图表</text>
          <text class="text-xs text-subtle">按课程查看分享数量与浏览表现</text>
        </view>
        <image src="/static/icons/chevron-right.png" mode="aspectFit" class="h-4 w-4 shrink-0" />
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import AppCard from '@/components/AppCard.vue'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

const emit = defineEmits<{
  profileEdit: []
  security: []
  stats: []
}>()
</script>
