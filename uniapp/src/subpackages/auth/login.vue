<template>
  <view class="min-h-screen bg-canvas px-4 pt-6 pb-[env(safe-area-inset-bottom)] text-ink">
    <AppCard padding="lg">
      <view class="flex flex-col gap-3">
        <AppTag variant="brand" size="sm" custom-class="self-start">auth 分包</AppTag>
        <text class="text-xl font-medium text-ink">学生登录（占位页）</text>
        <text class="text-sm leading-relaxed text-muted">
          本页为 HTTP 401 鉴权跳转承接页，Story 10.3 将在此落地账号密码登录、注册与重置密码闭环。
        </text>
        <text v-if="redirectTarget" class="text-xs text-subtle">
          待返回路径：{{ redirectTarget }}
        </text>
        <AppButton variant="secondary" size="md" :block="true" @click="goBack">
          返回上一页
        </AppButton>
      </view>
    </AppCard>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'

const redirectTarget = ref('')

onLoad((options) => {
  if (typeof options?.redirect === 'string' && options.redirect.trim().length > 0) {
    try {
      redirectTarget.value = decodeURIComponent(options.redirect.trim())
    } catch {
      redirectTarget.value = ''
    }
  }
})

function goBack(): void {
  uni.navigateBack({
    fail: () => {
      uni.switchTab({
        url: '/pages/courses/index',
      })
    },
  })
}
</script>
