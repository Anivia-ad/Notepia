<template>
  <AppCard padding="lg">
    <view class="flex flex-col gap-4">
      <view class="flex flex-col gap-2 rounded-xl border border-line bg-canvas p-3.5">
        <view class="flex flex-row items-center justify-between gap-2">
          <text class="text-xs text-muted">当前账号</text>
          <text class="text-xs font-medium text-ink">@{{ username || '同学' }}</text>
        </view>
        <view v-if="email" class="flex flex-row items-center justify-between gap-2">
          <text class="text-xs text-muted">绑定邮箱</text>
          <text class="min-w-0 truncate text-xs font-medium text-ink">{{ email }}</text>
        </view>
        <text class="pt-0.5 text-xs leading-relaxed text-subtle">
          如需更换绑定邮箱或修改密码，请前往「账号安全」页面。
        </text>
      </view>

      <view class="flex flex-col gap-1.5">
        <view class="flex flex-row items-center justify-between gap-2">
          <text class="text-sm font-medium text-ink">昵称</text>
          <text
            :class="[
              'text-xs tabular-nums',
              isNicknameOverLimit ? 'font-medium text-danger' : 'text-subtle',
            ]"
          >
            {{ nicknameLength }}/{{ NICKNAME_MAX_LENGTH }}
          </text>
        </view>

        <view
          :class="[
            'rounded-xl border bg-surface-pure px-3.5 transition-colors',
            nicknameError || isNicknameOverLimit
              ? 'border-danger'
              : nicknameFocused
                ? 'border-focus'
                : 'border-line-warm',
            submitting ? 'opacity-60' : '',
          ]"
        >
          <input
            :value="nickname"
            :disabled="submitting"
            :maxlength="-1"
            :adjust-position="true"
            :cursor-spacing="24"
            confirm-type="next"
            placeholder="输入社区展示昵称（留空则显示用户名）"
            placeholder-class="text-subtle"
            class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
            @input="onNicknameInput"
            @focus="nicknameFocused = true"
            @blur="nicknameFocused = false"
          />
        </view>

        <text v-if="nicknameError" class="text-xs leading-normal text-danger">
          {{ nicknameError }}
        </text>
        <text v-else-if="isNicknameOverLimit" class="text-xs leading-normal text-danger">
          昵称长度不能超过 {{ NICKNAME_MAX_LENGTH }} 个字符
        </text>
      </view>

      <view class="flex flex-col gap-1.5">
        <view class="flex flex-row items-center justify-between gap-2">
          <text class="text-sm font-medium text-ink">个人简介</text>
          <text
            :class="[
              'text-xs tabular-nums',
              isBioOverLimit ? 'font-medium text-danger' : 'text-subtle',
            ]"
          >
            {{ bioLength }}/{{ BIO_MAX_LENGTH }}
          </text>
        </view>

        <view
          :class="[
            'rounded-xl border bg-surface-pure px-3.5 py-2.5 transition-colors',
            bioError || isBioOverLimit
              ? 'border-danger'
              : bioFocused
                ? 'border-focus'
                : 'border-line-warm',
            submitting ? 'opacity-60' : '',
          ]"
        >
          <textarea
            :value="bio"
            :disabled="submitting"
            :maxlength="-1"
            :adjust-position="true"
            :cursor-spacing="24"
            :show-confirm-bar="false"
            placeholder="写一句话介绍你的专业方向或学习习惯..."
            placeholder-class="text-subtle"
            class="h-[280rpx] w-full text-sm leading-relaxed text-ink"
            @input="onBioInput"
            @focus="bioFocused = true"
            @blur="bioFocused = false"
          />
        </view>

        <text v-if="bioError" class="text-xs leading-normal text-danger">
          {{ bioError }}
        </text>
        <text v-else-if="isBioOverLimit" class="text-xs leading-normal text-danger">
          个人简介长度不能超过 {{ BIO_MAX_LENGTH }} 个字符
        </text>
      </view>

      <view v-if="submitError" class="rounded-xl border border-danger bg-canvas px-3.5 py-2.5">
        <text class="text-xs leading-relaxed text-danger">{{ submitError }}</text>
      </view>

      <view class="flex flex-col gap-3 pt-1">
        <AppButton
          variant="primary"
          size="lg"
          :block="true"
          :loading="submitting"
          @click="emit('submit')"
        >
          保存修改
        </AppButton>

        <AppButton
          variant="secondary"
          size="md"
          :block="true"
          :disabled="submitting"
          @click="emit('cancel')"
        >
          取消并返回
        </AppButton>
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import { BIO_MAX_LENGTH, NICKNAME_MAX_LENGTH } from '../utils/userValidation'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  username: string
  email: string
  nickname: string
  bio: string
  nicknameLength: number
  bioLength: number
  isNicknameOverLimit: boolean
  isBioOverLimit: boolean
  nicknameError?: string
  bioError?: string
  submitError?: string
  submitting?: boolean
}

withDefaults(defineProps<Props>(), {
  nicknameError: '',
  bioError: '',
  submitError: '',
  submitting: false,
})

const emit = defineEmits<{
  'update:nickname': [value: string]
  'update:bio': [value: string]
  submit: []
  cancel: []
}>()

const nicknameFocused = ref(false)
const bioFocused = ref(false)

function readInputEventValue(event: unknown): string {
  if (typeof event === 'string') {
    return event
  }
  if (typeof event !== 'object' || event === null) {
    return ''
  }
  const payload = event as {
    detail?: { value?: unknown }
    target?: { value?: unknown }
  }
  const value = payload.detail?.value ?? payload.target?.value
  return typeof value === 'string' ? value : ''
}

function onNicknameInput(event: unknown): void {
  emit('update:nickname', readInputEventValue(event))
}

function onBioInput(event: unknown): void {
  emit('update:bio', readInputEventValue(event))
}
</script>
