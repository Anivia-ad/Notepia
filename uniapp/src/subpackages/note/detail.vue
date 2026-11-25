<template>
  <view class="min-h-screen bg-canvas px-4 pb-[env(safe-area-inset-bottom)] pt-6 text-ink">
    <AppCard padding="lg">
      <view class="flex flex-col gap-3">
        <AppTag variant="sand" size="sm" custom-class="self-start">note 分包</AppTag>
        <text class="text-xl font-medium text-ink">笔记详情（占位页）</text>
        <text class="text-sm leading-relaxed text-muted">
          {{
            noteId !== null
              ? `已校验笔记 ID：#${noteId}，Story 10.4 将接入 mp-html 渲染与评论互动。`
              : '未检测到合法正整数笔记 ID 参数。'
          }}
        </text>
      </view>
    </AppCard>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'

const noteId = ref<number | null>(null)

onLoad((options) => {
  const raw = typeof options?.id === 'string' ? options.id.trim() : ''
  const parsed = /^[1-9]\d*$/.test(raw) ? Number(raw) : NaN
  noteId.value = Number.isSafeInteger(parsed) ? parsed : null
})
</script>
