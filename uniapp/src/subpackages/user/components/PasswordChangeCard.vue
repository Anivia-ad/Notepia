<template>
  <AppCard padding="lg">
    <view class="flex flex-col gap-4">
      <view class="flex flex-col gap-1">
        <text class="text-[34rpx] font-medium leading-[1.3] text-ink">修改密码</text>
        <text class="text-xs leading-relaxed text-subtle">
          验证码将发送至当前绑定邮箱，修改成功后需使用新密码重新登录。
        </text>
      </view>

      <view class="flex flex-col gap-1.5">
        <text class="text-sm font-medium text-ink">当前密码</text>
        <view
          :class="[
            'rounded-xl border bg-surface-pure px-3.5 transition-colors',
            oldPasswordError
              ? 'border-danger'
              : focusField === 'old'
                ? 'border-focus'
                : 'border-line-warm',
            submitting ? 'opacity-60' : '',
          ]"
        >
          <input
            :value="oldPassword"
            password
            :disabled="submitting"
            :maxlength="PASSWORD_MAX_LENGTH"
            :adjust-position="true"
            :cursor-spacing="24"
            confirm-type="next"
            placeholder="请输入当前密码"
            placeholder-class="text-subtle"
            class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
            @input="emit('updateField', 'oldPassword', readInputValue($event))"
            @focus="focusField = 'old'"
            @blur="focusField = ''"
          />
        </view>
        <text v-if="oldPasswordError" class="text-xs leading-normal text-danger">
          {{ oldPasswordError }}
        </text>
      </view>

      <view class="flex flex-col gap-1.5">
        <text class="text-sm font-medium text-ink">新密码（6–50 位）</text>
        <view
          :class="[
            'rounded-xl border bg-surface-pure px-3.5 transition-colors',
            newPasswordError
              ? 'border-danger'
              : focusField === 'new'
                ? 'border-focus'
                : 'border-line-warm',
            submitting ? 'opacity-60' : '',
          ]"
        >
          <input
            :value="newPassword"
            password
            :disabled="submitting"
            :maxlength="PASSWORD_MAX_LENGTH"
            :adjust-position="true"
            :cursor-spacing="24"
            confirm-type="next"
            placeholder="请输入 6–50 位新密码"
            placeholder-class="text-subtle"
            class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
            @input="emit('updateField', 'newPassword', readInputValue($event))"
            @focus="focusField = 'new'"
            @blur="focusField = ''"
          />
        </view>
        <text v-if="newPasswordError" class="text-xs leading-normal text-danger">
          {{ newPasswordError }}
        </text>
      </view>

      <view class="flex flex-col gap-1.5">
        <text class="text-sm font-medium text-ink">确认新密码</text>
        <view
          :class="[
            'rounded-xl border bg-surface-pure px-3.5 transition-colors',
            confirmPasswordError
              ? 'border-danger'
              : focusField === 'confirm'
                ? 'border-focus'
                : 'border-line-warm',
            submitting ? 'opacity-60' : '',
          ]"
        >
          <input
            :value="confirmPassword"
            password
            :disabled="submitting"
            :maxlength="PASSWORD_MAX_LENGTH"
            :adjust-position="true"
            :cursor-spacing="24"
            confirm-type="next"
            placeholder="请再次输入新密码"
            placeholder-class="text-subtle"
            class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
            @input="emit('updateField', 'confirmPassword', readInputValue($event))"
            @focus="focusField = 'confirm'"
            @blur="focusField = ''"
          />
        </view>
        <text v-if="confirmPasswordError" class="text-xs leading-normal text-danger">
          {{ confirmPasswordError }}
        </text>
      </view>

      <view class="flex flex-col gap-1.5">
        <text class="text-sm font-medium text-ink">接收邮箱</text>
        <view class="flex flex-row items-center gap-3">
          <view
            class="flex min-h-[88rpx] min-w-0 flex-1 items-center rounded-xl border border-line bg-canvas px-3.5"
          >
            <text class="truncate text-sm text-muted">
              {{ currentEmail || '当前账号未绑定邮箱' }}
            </text>
          </view>
          <AppButton
            variant="secondary"
            size="md"
            :loading="sendingCode"
            :disabled="sendDisabled || submitting || !currentEmail"
            custom-class="shrink-0 whitespace-nowrap tabular-nums"
            @click="emit('sendCode')"
          >
            {{ sendButtonText }}
          </AppButton>
        </view>
      </view>

      <view class="flex flex-col gap-1.5">
        <text class="text-sm font-medium text-ink">6 位验证码</text>
        <view
          :class="[
            'rounded-xl border bg-surface-pure px-3.5 transition-colors',
            verificationCodeError
              ? 'border-danger'
              : focusField === 'code'
                ? 'border-focus'
                : 'border-line-warm',
            submitting ? 'opacity-60' : '',
          ]"
        >
          <input
            :value="verificationCode"
            type="number"
            :disabled="submitting"
            :maxlength="6"
            :adjust-position="true"
            :cursor-spacing="24"
            confirm-type="done"
            placeholder="请输入 6 位数字验证码"
            placeholder-class="text-subtle"
            class="h-[88rpx] min-h-[88rpx] w-full font-mono text-sm tabular-nums text-ink"
            @input="emit('updateField', 'verificationCode', readInputValue($event))"
            @focus="focusField = 'code'"
            @blur="focusField = ''"
            @confirm="emit('submit')"
          />
        </view>
        <text v-if="verificationCodeError" class="text-xs leading-normal text-danger">
          {{ verificationCodeError }}
        </text>
        <text v-else-if="codeSent" class="text-xs leading-normal text-subtle">
          验证码已发送至 {{ currentEmail }}，有效期 5 分钟
        </text>
      </view>

      <view v-if="submitError" class="rounded-xl border border-danger bg-canvas px-3.5 py-2.5">
        <text class="text-xs leading-relaxed text-danger">{{ submitError }}</text>
      </view>

      <AppButton
        variant="primary"
        size="lg"
        :block="true"
        :loading="submitting"
        @click="emit('submit')"
      >
        确认修改密码
      </AppButton>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import { PASSWORD_MAX_LENGTH } from '@/utils/validation'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  currentEmail: string
  oldPassword: string
  newPassword: string
  confirmPassword: string
  verificationCode: string
  oldPasswordError?: string
  newPasswordError?: string
  confirmPasswordError?: string
  verificationCodeError?: string
  submitError?: string
  submitting?: boolean
  sendingCode?: boolean
  sendDisabled?: boolean
  sendButtonText: string
  codeSent?: boolean
}

withDefaults(defineProps<Props>(), {
  oldPasswordError: '',
  newPasswordError: '',
  confirmPasswordError: '',
  verificationCodeError: '',
  submitError: '',
  submitting: false,
  sendingCode: false,
  sendDisabled: false,
  codeSent: false,
})

const emit = defineEmits<{
  updateField: [
    field: 'oldPassword' | 'newPassword' | 'confirmPassword' | 'verificationCode',
    value: string,
  ]
  sendCode: []
  submit: []
}>()

const focusField = ref<'old' | 'new' | 'confirm' | 'code' | ''>('')

function readInputValue(event: unknown): string {
  if (typeof event === 'string') {
    return event
  }
  if (typeof event !== 'object' || event === null) {
    return ''
  }
  const payload = event as { detail?: { value?: unknown }; target?: { value?: unknown } }
  const val = payload.detail?.value ?? payload.target?.value
  return typeof val === 'string' ? val : ''
}
</script>
