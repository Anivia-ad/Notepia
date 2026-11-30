<template>
  <AppCard padding="lg">
    <view class="flex flex-col gap-4">
      <view class="flex flex-col gap-2 rounded-xl border border-line bg-canvas p-3.5">
        <view class="flex flex-row items-center justify-between gap-2">
          <text class="text-xs text-muted">当前账号</text>
          <text class="text-xs font-medium text-ink">@{{ username || '同学' }}</text>
        </view>
        <view v-if="email" class="flex flex-row items-center justify-between gap-2">
          <text class="shrink-0 text-xs text-muted">绑定邮箱</text>
          <text class="min-w-0 truncate text-xs font-medium text-ink">{{ email }}</text>
        </view>
        <text class="pt-0.5 text-xs leading-relaxed text-subtle">
          如需更换绑定邮箱或修改密码，请前往「账号安全」页面。
        </text>
      </view>

      <view class="flex flex-col gap-1.5">
        <text class="text-sm font-medium text-ink">头像</text>

        <!-- #ifdef MP-WEIXIN -->
        <button
          open-type="chooseAvatar"
          :disabled="submitting"
          :class="avatarButtonClass"
          @chooseavatar="onChooseAvatar"
        >
          <view class="flex min-w-0 flex-1 flex-row items-center gap-3">
            <view
              class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-sand"
            >
              <image
                v-if="showAvatarImage"
                :src="avatarUrl"
                mode="aspectFill"
                class="h-full w-full"
                @error="avatarLoadFailed = true"
              />
              <text v-else class="text-lg font-medium text-ink-charcoal">{{ avatarInitial }}</text>
            </view>
            <view class="flex min-w-0 flex-1 flex-col gap-0.5">
              <text class="text-sm font-medium text-ink">更换微信头像</text>
              <text class="text-xs text-subtle">
                {{
                  hasPendingAvatar ? '已选新头像，点击「保存修改」生效' : '使用微信头像或相册图片'
                }}
              </text>
            </view>
          </view>
          <text class="shrink-0 text-xs font-medium text-brand">选择</text>
        </button>
        <!-- #endif -->

        <!-- #ifndef MP-WEIXIN -->
        <view
          class="flex min-h-[120rpx] flex-row items-center gap-3 rounded-xl border border-line-warm bg-surface-pure px-3.5 py-2.5"
        >
          <view
            class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-sand"
          >
            <image
              v-if="showAvatarImage"
              :src="avatarUrl"
              mode="aspectFill"
              class="h-full w-full"
              @error="avatarLoadFailed = true"
            />
            <text v-else class="text-lg font-medium text-ink-charcoal">{{ avatarInitial }}</text>
          </view>
          <view class="flex min-w-0 flex-1 flex-col gap-0.5">
            <text class="text-sm font-medium text-ink">当前头像</text>
            <text class="text-xs text-subtle">可在微信小程序端点击选择并同步微信头像</text>
          </view>
        </view>
        <!-- #endif -->
      </view>

      <view class="flex flex-col gap-1.5">
        <view class="flex flex-row items-center justify-between gap-2">
          <text class="text-sm font-medium text-ink">昵称</text>
          <text :class="nicknameCounterClass">{{ nicknameLength }}/{{ NICKNAME_MAX_LENGTH }}</text>
        </view>

        <view :class="nicknameWrapperClass">
          <!-- #ifdef MP-WEIXIN -->
          <input
            type="nickname"
            :value="nickname"
            :disabled="submitting"
            :maxlength="-1"
            :adjust-position="true"
            :cursor-spacing="24"
            confirm-type="next"
            placeholder="输入社区展示昵称（可点击填入微信昵称）"
            placeholder-class="text-subtle"
            class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
            @input="onNicknameInput"
            @focus="nicknameFocused = true"
            @blur="onNicknameBlur"
            @nicknamereview="onNicknameReview"
          />
          <!-- #endif -->
          <!-- #ifndef MP-WEIXIN -->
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
            @blur="onNicknameBlur"
          />
          <!-- #endif -->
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
          <text :class="bioCounterClass">{{ bioLength }}/{{ BIO_MAX_LENGTH }}</text>
        </view>

        <view :class="bioWrapperClass">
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
import { computed, ref, watch } from 'vue'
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
  avatarUrl?: string
  avatarInitial?: string
  hasPendingAvatar?: boolean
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

const props = withDefaults(defineProps<Props>(), {
  avatarUrl: '',
  avatarInitial: '学',
  hasPendingAvatar: false,
  nicknameError: '',
  bioError: '',
  submitError: '',
  submitting: false,
})

const emit = defineEmits<{
  'choose-avatar': [filePath: string]
  'update:nickname': [value: string]
  'nickname-review': [passed: boolean]
  'update:bio': [value: string]
  submit: []
  cancel: []
}>()

const nicknameFocused = ref(false)
const bioFocused = ref(false)
const avatarLoadFailed = ref(false)

watch(
  () => props.avatarUrl,
  () => {
    avatarLoadFailed.value = false
  },
)

const showAvatarImage = computed(() => Boolean(props.avatarUrl) && !avatarLoadFailed.value)

const avatarButtonClass = computed(() =>
  [
    'avatar-choose-btn flex min-h-[120rpx] w-full flex-row items-center justify-between gap-3 rounded-xl border border-line-warm bg-surface-pure px-3.5 py-2.5 text-left transition-opacity',
    props.submitting ? 'opacity-60' : 'active:opacity-80',
  ].join(' '),
)

const nicknameCounterClass = computed(() =>
  [
    'text-xs tabular-nums',
    props.isNicknameOverLimit ? 'font-medium text-danger' : 'text-subtle',
  ].join(' '),
)

const nicknameWrapperClass = computed(() =>
  [
    'rounded-xl border bg-surface-pure px-3.5 transition-colors',
    props.nicknameError || props.isNicknameOverLimit
      ? 'border-danger'
      : nicknameFocused.value
        ? 'border-focus'
        : 'border-line-warm',
    props.submitting ? 'opacity-60' : '',
  ]
    .filter(Boolean)
    .join(' '),
)

const bioCounterClass = computed(() =>
  ['text-xs tabular-nums', props.isBioOverLimit ? 'font-medium text-danger' : 'text-subtle'].join(
    ' ',
  ),
)

const bioWrapperClass = computed(() =>
  [
    'rounded-xl border bg-surface-pure px-3.5 py-2.5 transition-colors',
    props.bioError || props.isBioOverLimit
      ? 'border-danger'
      : bioFocused.value
        ? 'border-focus'
        : 'border-line-warm',
    props.submitting ? 'opacity-60' : '',
  ]
    .filter(Boolean)
    .join(' '),
)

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

function onChooseAvatar(event: unknown): void {
  if (props.submitting || typeof event !== 'object' || event === null) {
    return
  }
  const detail = (event as { detail?: { avatarUrl?: unknown } }).detail
  const avatarUrl = typeof detail?.avatarUrl === 'string' ? detail.avatarUrl.trim() : ''
  if (avatarUrl) {
    emit('choose-avatar', avatarUrl)
  }
}

function onNicknameInput(event: unknown): void {
  emit('update:nickname', readInputEventValue(event))
}

function onNicknameBlur(event: unknown): void {
  nicknameFocused.value = false
  const value = readInputEventValue(event)
  if (value !== props.nickname) {
    emit('update:nickname', value)
  }
}

function onNicknameReview(event: unknown): void {
  if (typeof event !== 'object' || event === null) {
    emit('nickname-review', true)
    return
  }
  const detail = (event as { detail?: { pass?: unknown } }).detail
  emit('nickname-review', detail?.pass !== false)
}

function onBioInput(event: unknown): void {
  emit('update:bio', readInputEventValue(event))
}
</script>

<style>
.avatar-choose-btn {
  margin: 0;
  line-height: normal;
}

.avatar-choose-btn::after {
  border: none;
}
</style>
