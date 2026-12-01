<template>
  <view
    class="flex min-h-screen flex-col gap-4 bg-canvas px-4 pb-[calc(36rpx+env(safe-area-inset-bottom))] pt-4 text-ink"
  >
    <view class="flex flex-col gap-1">
      <AppTag variant="sand" size="sm" custom-class="self-start">Notepia · 关于</AppTag>
      <text class="text-[40rpx] font-medium leading-[1.25] text-ink">关于我们</text>
      <text class="text-sm leading-relaxed text-muted">
        广州南方学院 · 工学院《项目开发实训2》课程作品
      </text>
    </view>

    <AppCard padding="lg">
      <view class="flex flex-col gap-3">
        <view class="flex flex-row items-center justify-between gap-2">
          <text class="text-[32rpx] font-medium text-ink">校园 Markdown 笔记共享社区</text>
          <AppTag variant="brand" size="sm">码头牛批</AppTag>
        </view>
        <text class="text-sm leading-relaxed text-muted">
          围绕高校课程学习资料沉淀需求，打造集课程导航、Markdown 创作导入、评论互动、内容合规与多端联动于一体的轻量学习社区。
        </text>
        <view class="h-[1px] bg-line" />
        <view class="flex flex-row items-center justify-between gap-3">
          <view class="flex flex-col gap-0.5">
            <text class="text-xs text-subtle">小组名称</text>
            <text class="text-sm font-medium text-ink">码头牛批</text>
          </view>
          <view class="flex flex-col gap-0.5">
            <text class="text-xs text-subtle">指导教师</text>
            <text class="text-sm font-medium text-ink">龙伟麟</text>
          </view>
          <view class="flex flex-col gap-0.5">
            <text class="text-xs text-subtle">成员人数</text>
            <text class="text-sm font-medium text-ink">3 人</text>
          </view>
        </view>
      </view>
    </AppCard>

    <view class="flex flex-col gap-2.5">
      <view class="flex flex-row items-baseline justify-between px-1">
        <text class="text-[32rpx] font-medium text-ink">小组全体成员</text>
        <text class="text-xs text-subtle">Notepia 研发团队</text>
      </view>

      <AppCard v-for="member in TEAM_MEMBERS" :key="member.studentId" padding="md">
        <view class="flex flex-row items-center gap-3">
          <view
            class="flex h-[76rpx] w-[76rpx] shrink-0 items-center justify-center rounded-full bg-brand-tint text-base font-semibold text-brand"
          >
            <text>{{ member.initial }}</text>
          </view>
          <view class="flex min-w-0 flex-1 flex-col gap-0.5">
            <view class="flex flex-row items-baseline gap-2">
              <text class="text-base font-medium text-ink">{{ member.name }}</text>
              <text class="text-xs tabular-nums text-subtle">{{ member.studentId }}</text>
            </view>
            <text class="text-xs font-medium text-brand">{{ member.role }}</text>
          </view>
        </view>
      </AppCard>
    </view>

    <AppButton variant="secondary" size="lg" :block="true" @click="handleBack">
      返回上一页
    </AppButton>
  </view>
</template>

<script setup lang="ts">
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppTag from '@/components/AppTag.vue'

interface TeamMemberItem {
  studentId: string
  name: string
  initial: string
  role: string
}

const TEAM_MEMBERS: TeamMemberItem[] = [
  {
    studentId: '2320118097',
    name: '卢嘉亮',
    initial: '卢',
    role: '组长',
  },
  {
    studentId: '2320118107',
    name: '郑泽森',
    initial: '郑',
    role: '成员',
  },
  {
    studentId: '2320118116',
    name: '陈炜明',
    initial: '陈',
    role: '成员',
  },
]

function handleBack(): void {
  const pages = getCurrentPages()
  if (pages.length > 1) {
    uni.navigateBack()
    return
  }
  uni.switchTab({
    url: '/pages/courses/index',
  })
}
</script>
