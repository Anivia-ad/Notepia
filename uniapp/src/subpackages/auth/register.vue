<template>
  <view class="min-h-screen bg-canvas px-4 pb-[env(safe-area-inset-bottom)] pt-5 text-ink">
    <view class="flex flex-col gap-5 pb-8">
      <view class="flex flex-col gap-1.5">
        <AppTag variant="sand" size="sm" custom-class="self-start">Notepia · 学生注册</AppTag>
        <text class="text-2xl font-medium text-ink">创建你的课程笔记账号</text>
        <text class="text-sm leading-relaxed text-muted">
          邮箱用于验证身份、后续找回密码与个人中心资料维护。
        </text>
      </view>

      <AppCard padding="lg">
        <view class="flex flex-col gap-4">
          <text class="text-lg font-medium text-ink">账号注册</text>

          <AuthField
            v-model="form.username"
            label="账号"
            placeholder="请输入3-50位账号"
            :maxlength="USERNAME_MAX_LENGTH"
            :error="errors.username"
            :disabled="loading"
            confirm-type="next"
            @update:model-value="clearFieldError('username')"
            @blur="validateUsernameField"
          />

          <AuthField
            v-model="form.email"
            label="邮箱"
            placeholder="请输入常用邮箱"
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
            hint="验证码将发送至你填写的邮箱，有效期 5 分钟"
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
            v-model="form.password"
            label="密码"
            placeholder="请输入6-50位密码"
            :is-password="true"
            :maxlength="PASSWORD_MAX_LENGTH"
            :error="errors.password"
            :disabled="loading"
            confirm-type="next"
            @update:model-value="clearFieldError('password')"
            @blur="validatePasswordField"
          />

          <AuthField
            v-model="form.confirmPassword"
            label="确认密码"
            placeholder="请再次输入密码"
            :is-password="true"
            :maxlength="PASSWORD_MAX_LENGTH"
            :error="errors.confirmPassword"
            :disabled="loading"
            confirm-type="done"
            @update:model-value="clearFieldError('confirmPassword')"
            @blur="validateConfirmPasswordField"
            @confirm="handleRegister"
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
            @click="handleRegister"
          >
            注册并登录
          </AppButton>

          <view class="flex flex-row items-center justify-center gap-1 pt-1 text-sm text-muted">
            <text>已有账号？</text>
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
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH, USERNAME_MAX_LENGTH } from '@/utils/validation'
import AuthField from './components/AuthField.vue'
import { useRegisterPage } from './composables/useAuthPages'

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
  validateUsernameField,
  validateEmailField,
  validateCodeField,
  validatePasswordField,
  validateConfirmPasswordField,
  handleRegister,
  goToLogin,
  handleBackHome,
} = useRegisterPage()

onLoad((options) => {
  handleLoad(options)
})

onUnload(() => {
  handleUnload()
})
</script>
