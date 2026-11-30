<template>
  <view
    class="flex min-h-screen flex-col gap-4 bg-canvas px-4 pb-[calc(32rpx+env(safe-area-inset-bottom))] pt-4 text-ink"
  >
    <view class="flex flex-col gap-1">
      <AppTag variant="sand" size="sm" custom-class="self-start">个人档案</AppTag>
      <text class="text-[40rpx] font-medium leading-[1.25] text-ink">编辑资料</text>
      <text class="text-sm leading-relaxed text-muted">
        更新你在社区卡片与评论区展示的昵称和个人简介
      </text>
    </view>

    <view v-if="needsLogin" class="flex flex-col gap-3">
      <AppEmptyState
        title="请先登录后再查看"
        description="登录后可修改你的社区昵称与个人简介。"
        action-text="去登录"
        @action="handleRequestLogin"
      />
      <view class="flex items-center justify-center">
        <view
          class="inline-flex min-h-[88rpx] items-center justify-center px-4 text-sm text-muted active:opacity-80"
          @tap="handleGoBack"
        >
          <text>返回个人中心</text>
        </view>
      </view>
    </view>

    <AppCard v-else-if="loading" padding="lg">
      <view class="flex flex-col gap-4">
        <view class="h-20 w-full rounded-xl bg-surface-sand" />
        <view class="h-[88rpx] w-full rounded-xl bg-surface-sand" />
        <view class="h-[280rpx] w-full rounded-xl bg-surface-sand" />
        <view class="h-[96rpx] w-full rounded-xl bg-surface-sand" />
      </view>
    </AppCard>

    <AppEmptyState
      v-else-if="loadError"
      title="个人资料加载失败"
      :description="loadError"
      action-text="重新加载"
      @action="handleRetryLoad"
    />

    <ProfileEditFormCard
      v-else
      :username="username"
      :email="email"
      :avatar-url="avatarPreviewUrl"
      :avatar-initial="avatarInitial"
      :has-pending-avatar="hasPendingAvatar"
      :nickname="form.nickname"
      :bio="form.bio"
      :nickname-length="nicknameLength"
      :bio-length="bioLength"
      :is-nickname-over-limit="isNicknameOverLimit"
      :is-bio-over-limit="isBioOverLimit"
      :nickname-error="fieldErrors.nickname"
      :bio-error="fieldErrors.bio"
      :submit-error="submitError"
      :submitting="submitting"
      @choose-avatar="selectAvatar"
      @update:nickname="updateNickname"
      @nickname-review="handleNicknameReview"
      @update:bio="updateBio"
      @submit="handleSubmit"
      @cancel="handleCancel"
    />
  </view>
</template>

<script setup lang="ts">
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import AppCard from '@/components/AppCard.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppTag from '@/components/AppTag.vue'
import ProfileEditFormCard from './components/ProfileEditFormCard.vue'
import { useProfileEditPage } from './composables/useProfileEditPage'

const {
  needsLogin,
  loading,
  loadError,
  submitting,
  submitError,
  username,
  email,
  avatarPreviewUrl,
  avatarInitial,
  hasPendingAvatar,
  form,
  fieldErrors,
  nicknameLength,
  bioLength,
  isNicknameOverLimit,
  isBioOverLimit,
  handleLoad,
  handleShow,
  handleUnload,
  handleRequestLogin,
  handleRetryLoad,
  handleGoBack,
  selectAvatar,
  updateNickname,
  handleNicknameReview,
  updateBio,
  handleSubmit,
  handleCancel,
} = useProfileEditPage()

onLoad(() => {
  handleLoad()
})

onShow(() => {
  handleShow()
})

onUnload(() => {
  handleUnload()
})
</script>
