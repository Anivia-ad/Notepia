<template>
  <view class="min-h-screen bg-canvas px-4 pb-[env(safe-area-inset-bottom)] pt-5 text-ink">
    <view class="flex flex-col gap-5 pb-8">
      <view class="flex flex-col gap-1.5">
        <AppTag variant="sand" size="sm" custom-class="self-start">Notepia · 找回密码</AppTag>
        <text class="text-2xl font-medium text-ink">忘记密码</text>
        <text class="text-sm leading-relaxed text-muted">
          通过注册邮箱验证码重置密码，重置成功后可使用新密码重新登录。
        </text>
      </view>

      <AppCard padding="lg">
        <view class="flex flex-col gap-4">
          <text class="text-lg font-medium text-ink">重置密码</text>

          <AuthField
            v-model="form.email"
            label="注册邮箱"
            placeholder="请输入注册时使用的邮箱"
            :maxlength="EMAIL_MAX_LENGTH"
            :error="errors.email"
            :disabled="loading"
            confirm-type="next"
            @update:model-value="clearFieldError('email')"
            @blur="validateEmailField"
          />

          <AuthField
            v-model="form.verificationCode"
            label="邮箱验证码"
            placeholder="请输入6位验证码"
            input-type="number"
            :maxlength="6"
            :error="errors.verificationCode"
            hint="验证码有效期 5 分钟"
            :disabled="loading"
            confirm-type="next"
            @update:model-value="clearFieldError('verificationCode')"
            @blur="validateCodeField"
          >
            <template #suffix>
              <AppButton
                variant="secondary"
                size="md"
                :loading="sendingCode"
                :disabled="sendDisabled || loading"
                custom-class="shrink-0 whitespace-nowrap"
                @click="handleSendCode"
              >
                {{ buttonText }}
              </AppButton>
            </template>
          </AuthField>

          <AuthField
            v-model="form.newPassword"
            label="新密码"
            placeholder="请输入新密码（6-50位）"
            :is-password="true"
            :maxlength="PASSWORD_MAX_LENGTH"
            :error="errors.newPassword"
            :disabled="loading"
            confirm-type="next"
            @update:model-value="clearFieldError('newPassword')"
            @blur="validateNewPasswordField"
          />

          <AuthField
            v-model="form.confirmPassword"
            label="确认新密码"
            placeholder="请再次输入新密码"
            :is-password="true"
            :maxlength="PASSWORD_MAX_LENGTH"
            :error="errors.confirmPassword"
            :disabled="loading"
            confirm-type="done"
            @update:model-value="clearFieldError('confirmPassword')"
            @blur="validateConfirmPasswordField"
            @confirm="handleResetPassword"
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
            @click="handleResetPassword"
          >
            重置密码
          </AppButton>

          <view class="flex flex-row items-center justify-center gap-1 pt-1 text-sm text-muted">
            <text>想起密码了？</text>
            <view
              class="inline-flex min-h-[88rpx] items-center px-1 font-medium text-brand active:opacity-80"
              @tap="goToLogin"
            >
              <text>去登录</text>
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
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH } from '@/utils/validation'
import AuthField from './components/AuthField.vue'
import { useResetPasswordPage } from './composables/useAuthPages'

const {
  loading,
  submitError,
  form,
  errors,
  sendingCode,
  sendDisabled,
  buttonText,
  handleSendCode,
  handleLoad,
  handleUnload,
  clearFieldError,
  validateEmailField,
  validateCodeField,
  validateNewPasswordField,
  validateConfirmPasswordField,
  handleResetPassword,
  goToLogin,
  handleBackHome,
} = useResetPasswordPage()

onLoad((options) => {
  handleLoad(options)
})

onUnload(() => {
  handleUnload()
})
</script>
