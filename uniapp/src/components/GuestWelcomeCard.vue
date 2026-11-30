<template>
  <AppCard padding="lg" :elevated="true">
    <view class="flex flex-col gap-4">
      <view class="flex flex-row items-center justify-between gap-2">
        <view class="flex flex-col gap-1">
          <text class="text-lg font-medium text-ink">未登录访客</text>
          <text class="text-xs text-subtle">当前处于匿名浏览状态</text>
        </view>
        <AppTag variant="sand" size="sm">匿名浏览</AppTag>
      </view>

      <text class="text-sm leading-relaxed text-muted">
        登录后可管理个人档案、查看课程统计并管理已发布的笔记。
      </text>

      <view class="flex flex-row items-center gap-3 pt-1">
        <AppButton variant="primary" size="md" custom-class="flex-1" @click="emit('login')">
          去登录
        </AppButton>
        <AppButton variant="secondary" size="md" custom-class="flex-1" @click="emit('register')">
          去注册
        </AppButton>
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppTag from '@/components/AppTag.vue'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

const emit = defineEmits<{
  login: []
  register: []
}>()
</script>
