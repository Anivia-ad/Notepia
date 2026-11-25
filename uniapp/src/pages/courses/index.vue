<template>
  <view class="min-h-screen bg-canvas px-4 pb-[env(safe-area-inset-bottom)] pt-4 text-ink">
    <view class="flex flex-col gap-4 pb-6">
      <view class="flex flex-col gap-1.5">
        <AppTag variant="sand" size="sm" custom-class="self-start"> Notepia 校园笔记社区 </AppTag>
        <text class="text-xl font-medium text-ink">暖羊皮纸设计底座冒烟页</text>
        <text class="text-sm leading-relaxed text-muted">
          主包与分包路由、Tailwind 语义 Token、virtualHost 原子组件及请求原语已完成初始化。
        </text>
      </view>

      <AppCard padding="md" :elevated="true">
        <view class="flex flex-col gap-3">
          <view class="flex flex-row items-center justify-between gap-2">
            <text class="text-base font-medium text-ink">高等数学（上）</text>
            <AppTag variant="brand" size="sm">主包 TabBar</AppTag>
          </view>
          <text class="text-sm leading-relaxed text-muted">
            当前页面画布采用羊皮纸 #f5f4ed，卡片采用象牙白 #faf9f5，品牌行动色为陶土棕 #c96442。
          </text>
          <view class="flex flex-row items-center gap-3 pt-1">
            <AppButton variant="primary" size="md" custom-class="flex-1" @click="goToAuthLogin">
              体验登录分包
            </AppButton>
            <AppButton variant="secondary" size="md" custom-class="flex-1" @click="showSmokeToast">
              校验视觉交互
            </AppButton>
          </view>
        </view>
      </AppCard>

      <AppEmptyState
        title="课程列表将在 Story 10.2 接入"
        description="后续将直接复用 GET /api/course，支持匿名浏览与课程筛选。"
        action-text="前往笔记详情占位页"
        @action="goToNoteDetail"
      />
    </view>
  </view>
</template>

<script setup lang="ts">
function goToAuthLogin(): void {
  uni.navigateTo({
    url: '/subpackages/auth/login',
  })
}

function goToNoteDetail(): void {
  uni.navigateTo({
    url: '/subpackages/note/detail?id=1',
  })
}

function showSmokeToast(): void {
  uni.showToast({
    title: '语义 Token 与 virtualHost 布局正常',
    icon: 'none',
  })
}
</script>
