<template>
  <view class="min-h-screen bg-canvas px-4 pb-[env(safe-area-inset-bottom)] pt-5 text-ink">
    <view class="flex flex-col gap-5 pb-8">
      <view class="flex flex-col gap-1.5">
        <AppTag variant="sand" size="sm" custom-class="self-start">Notepia · 学生认证</AppTag>
        <text class="text-2xl font-medium text-ink">回到 Notepia</text>
        <text class="text-sm leading-relaxed text-muted">
          登录后继续发布校园笔记、参与评论讨论，并使用单笔记 AI 学习助手。
        </text>
      </view>

      <AppCard padding="lg">
        <view class="flex flex-col gap-4">
          <text class="text-lg font-medium text-ink">账号登录</text>

          <AuthField
            v-model="form.username"
            label="账号"
            placeholder="请输入账号"
            :maxlength="USERNAME_MAX_LENGTH"
            :error="errors.username"
            :disabled="loading"
            confirm-type="next"
            @update:model-value="clearFieldError('username')"
            @blur="validateUsernameField"
          />

          <AuthField
            v-model="form.password"
            label="密码"
            placeholder="请输入密码"
            :is-password="true"
            :maxlength="PASSWORD_MAX_LENGTH"
            :error="errors.password"
            :disabled="loading"
            confirm-type="done"
            @update:model-value="clearFieldError('password')"
            @blur="validatePasswordField"
            @confirm="handleLogin"
          />

          <view v-if="submitError" class="rounded-xl border border-danger bg-canvas px-3.5 py-2.5">
            <text class="text-xs leading-relaxed text-danger">{{ submitError }}</text>
          </view>

          <AppButton
            variant="primary"
            size="lg"
            :block="true"
            :loading="loading"
            custom-class="mt-1"
            @click="handleLogin"
          >
            登录
          </AppButton>

          <view class="flex flex-row items-center justify-between pt-1">
            <view
              class="inline-flex min-h-[88rpx] items-center px-1 text-sm font-medium text-brand active:opacity-80"
              @tap="goToResetPassword"
            >
              <text>忘记密码？</text>
            </view>

            <view class="flex flex-row items-center gap-1 text-sm text-muted">
              <text>还没有账号？</text>
              <view
                class="inline-flex min-h-[88rpx] items-center px-1 font-medium text-brand active:opacity-80"
                @tap="goToRegister"
              >
                <text>去注册</text>
              </view>
            </view>
          </view>

          <view class="flex flex-row items-center justify-center">
            <view
              class="inline-flex min-h-[88rpx] items-center px-3 text-xs text-subtle active:opacity-80"
              @tap="handleBackHome"
            >
              <text>暂不登录，返回首页</text>
            </view>
          </view>
        </view>
      </AppCard>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onLoad, onUnload } from '@dcloudio/uni-app'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppTag from '@/components/AppTag.vue'
import { PASSWORD_MAX_LENGTH, USERNAME_MAX_LENGTH } from '@/utils/validation'
import AuthField from './components/AuthField.vue'
import { useLoginPage } from './composables/useAuthPages'

const {
  loading,
  submitError,
  form,
  errors,
  handleLoad,
  handleUnload,
  clearFieldError,
  validateUsernameField,
  validatePasswordField,
  handleLogin,
  goToRegister,
  goToResetPassword,
  handleBackHome,
} = useLoginPage()

onLoad((options) => {
  handleLoad(options)
})

onUnload(() => {
  handleUnload()
})
</script>
