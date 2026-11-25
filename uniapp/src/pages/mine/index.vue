<template>
  <view class="min-h-screen bg-canvas px-4 pt-4 pb-[env(safe-area-inset-bottom)] text-ink">
    <view class="flex flex-col gap-4 pb-6">
      <AppCard padding="md">
        <view class="flex flex-col gap-3">
          <view class="flex flex-row items-center justify-between gap-2">
            <text class="text-lg font-medium text-ink">
              {{
                authStore.isLoggedIn ? authStore.loginUser?.username || '已登录同学' : '未登录访客'
              }}
            </text>
            <AppTag :variant="authStore.isLoggedIn ? 'brand' : 'sand'" size="sm">
              {{ authStore.isLoggedIn ? '已认证' : '匿名浏览' }}
            </AppTag>
          </view>
          <text class="text-sm leading-relaxed text-muted">
            个人中心主包占位页（Story 10.7 将接入笔记管理与 uCharts 课程统计入口）。
          </text>
          <view class="flex flex-row items-center gap-3 pt-1">
            <AppButton variant="primary" size="md" custom-class="flex-1" @click="goToLogin">
              前往登录分包
            </AppButton>
            <AppButton variant="secondary" size="md" custom-class="flex-1" @click="goToProfileEdit">
              资料设置分包
            </AppButton>
          </view>
        </view>
      </AppCard>
    </view>
  </view>
</template>

<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

function goToLogin(): void {
  uni.navigateTo({
    url: '/subpackages/auth/login',
  })
}

function goToProfileEdit(): void {
  uni.navigateTo({
    url: '/subpackages/user/profile-edit',
  })
}
</script>
