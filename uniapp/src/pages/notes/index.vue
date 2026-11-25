<template>
  <view class="min-h-screen bg-canvas px-4 pb-[env(safe-area-inset-bottom)] pt-4 text-ink">
    <view class="flex flex-col gap-4 pb-6">
      <AppCard padding="md">
        <view class="flex flex-col gap-2">
          <view class="flex flex-row items-center justify-between gap-2">
            <text class="text-lg font-medium text-ink">笔记广场</text>
            <AppTag variant="subtle" size="sm">Story 10.2</AppTag>
          </view>
          <text class="text-sm leading-relaxed text-muted">
            此页面为主包 TabBar 占位页，后续将承接分页笔记列表、课程筛选与后端分页搜索。
          </text>
        </view>
      </AppCard>

      <AppEmptyState
        title="暂无待展示笔记"
        description="点击下方按钮可预览分包详情页参数校验骨架。"
        action-text="打开示例笔记详情"
        @action="openSampleNote"
      />
    </view>
  </view>
</template>

<script setup lang="ts">
function openSampleNote(): void {
  uni.navigateTo({
    url: '/subpackages/note/detail?id=1',
  })
}
</script>
