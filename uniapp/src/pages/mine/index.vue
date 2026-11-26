<template>
  <view class="min-h-screen bg-canvas px-4 pb-[env(safe-area-inset-bottom)] pt-4 text-ink">
    <view class="flex flex-col gap-4 pb-8">
      <view class="flex flex-col gap-1">
        <AppTag variant="sand" size="sm" custom-class="self-start">Notepia · 我的</AppTag>
        <text class="text-xl font-medium text-ink">个人学习空间</text>
      </view>

      <AppCard v-if="!authStore.isLoggedIn" padding="lg">
        <view class="flex flex-col gap-4">
          <view class="flex flex-row items-center justify-between gap-2">
            <view class="flex flex-col gap-1">
              <text class="text-lg font-medium text-ink">未登录访客</text>
              <text class="text-xs text-subtle">当前处于匿名浏览状态</text>
            </view>
            <AppTag variant="sand" size="sm">匿名浏览</AppTag>
          </view>

          <text class="text-sm leading-relaxed text-muted">
            你可以直接浏览课程与公开笔记；登录后可同步个人资料、发布笔记、参与评论与使用 AI
            学习助手。
          </text>

          <view class="flex flex-row items-center gap-3 pt-1">
            <AppButton variant="primary" size="md" custom-class="flex-1" @click="goToLogin">
              去登录
            </AppButton>
            <AppButton variant="secondary" size="md" custom-class="flex-1" @click="goToRegister">
              去注册
            </AppButton>
          </view>
        </view>
      </AppCard>

      <template v-else>
        <AppCard padding="lg">
          <view class="flex flex-col gap-4">
            <view class="flex flex-row items-center justify-between gap-3">
              <view class="flex flex-row items-center gap-3">
                <view
                  class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-sand text-lg font-medium text-ink"
                >
                  <text>{{ avatarInitial }}</text>
                </view>
                <view class="flex flex-col gap-0.5">
                  <text class="text-lg font-medium text-ink">{{ studentDisplayName }}</text>
                  <text v-if="authStore.loginUser?.username" class="text-xs text-subtle">
                    @{{ authStore.loginUser.username }}
                  </text>
                </view>
              </view>
              <AppTag variant="brand" size="sm">已登录</AppTag>
            </view>

            <view
              v-if="authStore.loginUser?.email"
              class="flex flex-row items-center justify-between rounded-xl border border-line bg-canvas px-3.5 py-2.5"
            >
              <text class="text-xs text-muted">绑定邮箱</text>
              <text class="text-xs font-medium text-ink">{{ authStore.loginUser.email }}</text>
            </view>

            <text class="text-sm leading-relaxed text-muted">
              已保持当前登录会话，你可以继续浏览课程笔记或前往资料设置页维护个人档案。
            </text>
          </view>
        </AppCard>

        <AppCard padding="md">
          <view class="flex flex-col gap-2">
            <view
              class="flex min-h-[88rpx] flex-row items-center justify-between rounded-xl px-2 active:opacity-80"
              @tap="goToProfileEdit"
            >
              <view class="flex flex-col gap-0.5">
                <text class="text-sm font-medium text-ink">资料与账号设置</text>
                <text class="text-xs text-subtle">查看并维护学生个人资料与账号信息</text>
              </view>
              <image
                src="/static/icons/chevron-right.png"
                mode="aspectFit"
                class="h-4 w-4 shrink-0"
              />
            </view>

            <view class="h-[1px] bg-line" />

            <view
              class="flex min-h-[88rpx] flex-row items-center justify-between rounded-xl px-2 active:opacity-80"
              @tap="goToCoursesTab"
            >
              <view class="flex flex-col gap-0.5">
                <text class="text-sm font-medium text-ink">探索课程笔记</text>
                <text class="text-xs text-subtle">前往课程广场按学科浏览同学分享</text>
              </view>
              <image
                src="/static/icons/chevron-right.png"
                mode="aspectFit"
                class="h-4 w-4 shrink-0"
              />
            </view>
          </view>
        </AppCard>

        <AppButton variant="secondary" size="lg" :block="true" @click="handleLogout">
          退出登录
        </AppButton>
      </template>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppTag from '@/components/AppTag.vue'
import { useMinePage } from '@/composables/useMinePage'

const {
  authStore,
  studentDisplayName,
  avatarInitial,
  handleShow,
  goToLogin,
  goToRegister,
  goToProfileEdit,
  goToCoursesTab,
  handleLogout,
} = useMinePage()

onShow(() => {
  handleShow()
})
</script>
