<template>
  <view
    class="flex min-h-screen flex-col gap-4 bg-canvas px-4 pb-[calc(32rpx+env(safe-area-inset-bottom))] pt-4 text-ink"
  >
    <view class="flex flex-col gap-1">
      <AppTag variant="sand" size="sm" custom-class="self-start">安全保护</AppTag>
      <text class="text-[40rpx] font-medium leading-[1.25] text-ink">账号安全</text>
      <text class="text-sm leading-relaxed text-muted">
        分别管理登录密码、绑定邮箱与高风险账号注销操作
      </text>
    </view>

    <view v-if="needsLogin" class="flex flex-col gap-3">
      <AppEmptyState
        title="请先登录后再查看"
        description="登录后可修改密码、换绑邮箱或管理账号安全设置。"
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

    <AppCard v-else-if="loading && !hasSummaryIdentity" padding="lg">
      <view class="flex flex-col gap-4">
        <view class="h-16 w-full rounded-xl bg-surface-sand" />
        <view class="h-44 w-full rounded-xl bg-surface-sand" />
        <view class="h-40 w-full rounded-xl bg-surface-sand" />
      </view>
    </AppCard>

    <AppEmptyState
      v-else-if="loadError && !hasSummaryIdentity"
      title="安全信息加载失败"
      :description="loadError"
      action-text="重新加载"
      @action="handleRetryLoad"
    />

    <template v-else>
      <AccountSecuritySummaryBar :username="username" :email="currentEmail" />

      <PasswordChangeCard
        :current-email="currentEmail"
        :old-password="passwordForm.oldPassword"
        :new-password="passwordForm.newPassword"
        :confirm-password="passwordForm.confirmPassword"
        :verification-code="passwordForm.verificationCode"
        :old-password-error="passwordErrors.oldPassword"
        :new-password-error="passwordErrors.newPassword"
        :confirm-password-error="passwordErrors.confirmPassword"
        :verification-code-error="passwordErrors.verificationCode"
        :submit-error="passwordSubmitError"
        :submitting="passwordSubmitting"
        :sending-code="passwordSendingCode"
        :send-disabled="passwordSendDisabled"
        :send-button-text="passwordSendButtonText"
        :code-sent="passwordCodeSent"
        @update-field="updatePasswordField"
        @send-code="handleSendPasswordCode"
        @submit="handlePasswordSubmit"
      />

      <EmailChangeCard
        :current-email="currentEmail"
        :new-email="emailForm.newEmail"
        :verification-code="emailForm.verificationCode"
        :new-email-error="emailErrors.newEmail"
        :verification-code-error="emailErrors.verificationCode"
        :submit-error="emailSubmitError"
        :submitting="emailSubmitting"
        :sending-code="emailSendingCode"
        :send-disabled="emailSendDisabled"
        :send-button-text="emailSendButtonText"
        :code-sent="emailCodeSent"
        @update-field="updateEmailField"
        @send-code="handleSendEmailCode"
        @submit="handleEmailSubmit"
      />

      <DangerAccountDeletionCard
        :expanded="deleteExpanded"
        :password="deletePassword"
        :error="deleteError"
        :deleting="deleting"
        @open="openDeletePanel"
        @cancel="cancelDeletePanel"
        @update:password="updateDeletePassword"
        @confirm="handleConfirmDelete"
      />
    </template>
  </view>
</template>

<script setup lang="ts">
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import AppCard from '@/components/AppCard.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppTag from '@/components/AppTag.vue'
import AccountSecuritySummaryBar from './components/AccountSecuritySummaryBar.vue'
import DangerAccountDeletionCard from './components/DangerAccountDeletionCard.vue'
import EmailChangeCard from './components/EmailChangeCard.vue'
import PasswordChangeCard from './components/PasswordChangeCard.vue'
import { useSecurityPage } from './composables/useSecurityPage'

const {
  needsLogin,
  loading,
  loadError,
  username,
  currentEmail,
  hasSummaryIdentity,
  passwordForm,
  passwordErrors,
  passwordSubmitting,
  passwordSubmitError,
  passwordSendingCode,
  passwordCodeSent,
  passwordSendDisabled,
  passwordSendButtonText,
  emailForm,
  emailErrors,
  emailSubmitting,
  emailSubmitError,
  emailSendingCode,
  emailCodeSent,
  emailSendDisabled,
  emailSendButtonText,
  deleteExpanded,
  deletePassword,
  deleteError,
  deleting,
  handleLoad,
  handleShow,
  handleUnload,
  handleRequestLogin,
  handleGoBack,
  handleRetryLoad,
  updatePasswordField,
  updateEmailField,
  handleSendPasswordCode,
  handleSendEmailCode,
  handlePasswordSubmit,
  handleEmailSubmit,
  openDeletePanel,
  cancelDeletePanel,
  updateDeletePassword,
  handleConfirmDelete,
} = useSecurityPage()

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
