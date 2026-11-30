<template>
  <AppCard padding="lg">
    <view class="flex flex-col gap-4">
      <view class="flex flex-col gap-1">
        <text class="text-[34rpx] font-medium leading-[1.3] text-ink">换绑邮箱</text>
        <text class="text-xs leading-relaxed text-subtle">
          当前绑定：{{ currentEmail || '暂未绑定' }}。换绑成功后将即时生效，无需重新登录。
        </text>
      </view>

      <view class="flex flex-col gap-1.5">
        <text class="text-sm font-medium text-ink">新邮箱地址</text>
        <view class="flex flex-row items-center gap-3">
          <view :class="emailInputBoxClass">
            <input
              :value="newEmail"
              type="text"
              :disabled="submitting"
              :maxlength="EMAIL_MAX_LENGTH"
              :adjust-position="true"
              :cursor-spacing="24"
              confirm-type="next"
              placeholder="请输入新的邮箱地址"
              placeholder-class="text-subtle"
              class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
              @input="emit('updateField', 'newEmail', readInputValue($event))"
              @focus="focusField = 'email'"
              @blur="focusField = ''"
            />
          </view>
          <AppButton
            variant="secondary"
            size="md"
            :loading="sendingCode"
            :disabled="sendDisabled || submitting"
            custom-class="shrink-0 whitespace-nowrap tabular-nums"
            @click="emit('sendCode')"
          >
            {{ sendButtonText }}
          </AppButton>
        </view>
        <text v-if="newEmailError" class="text-xs leading-normal text-danger">
          {{ newEmailError }}
        </text>
      </view>

      <view class="flex flex-col gap-1.5">
        <text class="text-sm font-medium text-ink">6 位验证码</text>
        <view :class="codeInputBoxClass">
          <input
            :value="verificationCode"
            type="number"
            :disabled="submitting"
            :maxlength="6"
            :adjust-position="true"
            :cursor-spacing="24"
            confirm-type="done"
            placeholder="请输入新邮箱收到的 6 位验证码"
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
          验证码已发送至新邮箱，有效期 5 分钟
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
        确认更换邮箱
      </AppButton>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import { EMAIL_MAX_LENGTH } from '@/utils/validation'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  currentEmail: string
  newEmail: string
  verificationCode: string
  newEmailError?: string
  verificationCodeError?: string
  submitError?: string
  submitting?: boolean
  sendingCode?: boolean
  sendDisabled?: boolean
  sendButtonText: string
  codeSent?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  newEmailError: '',
  verificationCodeError: '',
  submitError: '',
  submitting: false,
  sendingCode: false,
  sendDisabled: false,
  codeSent: false,
})

const emit = defineEmits<{
  updateField: [field: 'newEmail' | 'verificationCode', value: string]
  sendCode: []
  submit: []
}>()

const focusField = ref<'email' | 'code' | ''>('')

function buildInputBoxClass(base: string, hasError: boolean, focused: boolean): string {
  const borderClass = hasError ? 'border-danger' : focused ? 'border-focus' : 'border-line-warm'
  return props.submitting ? `${base} ${borderClass} opacity-60` : `${base} ${borderClass}`
}

const emailInputBoxClass = computed(() =>
  buildInputBoxClass(
    'min-w-0 flex-1 rounded-xl border bg-surface-pure px-3.5 transition-colors',
    Boolean(props.newEmailError),
    focusField.value === 'email',
  ),
)

const codeInputBoxClass = computed(() =>
  buildInputBoxClass(
    'rounded-xl border bg-surface-pure px-3.5 transition-colors',
    Boolean(props.verificationCodeError),
    focusField.value === 'code',
  ),
)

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
