<template>
  <view class="flex flex-col gap-4">
    <view class="flex flex-col gap-1">
      <text class="text-lg font-medium text-ink">完善微信头像与昵称</text>
      <text class="text-xs leading-relaxed text-muted">
        已为你创建 Notepia 学生账号，可快捷同步微信头像与社区昵称，也可稍后在「我的」修改。
      </text>
    </view>

    <!-- #ifdef MP-WEIXIN -->
    <button
      open-type="chooseAvatar"
      :disabled="submitting"
      :class="avatarButtonClass"
      @chooseavatar="onChooseAvatar"
    >
      <view class="flex min-w-0 flex-1 flex-row items-center gap-3">
        <view
          class="flex h-[112rpx] w-[112rpx] shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-sand"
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
          <text class="text-sm font-medium text-ink">选择微信头像</text>
          <text class="text-xs text-subtle">
            {{ hasSelectedAvatar ? '已选定新头像，保存后生效' : '点击获取微信头像或从相册选取' }}
          </text>
        </view>
      </view>
      <text class="shrink-0 text-xs font-medium text-brand">点击选择</text>
    </button>
    <!-- #endif -->

    <!-- #ifndef MP-WEIXIN -->
    <view
      class="flex min-h-[128rpx] flex-row items-center gap-3 rounded-xl border border-line-warm bg-surface-pure px-4 py-3"
    >
      <view
        class="flex h-[112rpx] w-[112rpx] shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-sand"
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
        <text class="text-sm font-medium text-ink">头像预览</text>
        <text class="text-xs text-subtle">请在微信小程序端选择微信头像</text>
      </view>
    </view>
    <!-- #endif -->

    <view class="flex flex-col gap-1.5">
      <view class="flex flex-row items-center justify-between gap-2">
        <text class="text-sm font-medium text-ink">社区昵称（选填）</text>
        <text :class="nicknameCounterClass">{{ nicknameLength }}/{{ maxLength }}</text>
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
          confirm-type="done"
          placeholder="点击可使用微信昵称或输入自定义昵称"
          placeholder-class="text-subtle"
          class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
          @input="onNicknameInput"
          @focus="nicknameFocused = true"
          @blur="onNicknameBlur"
          @nicknamereview="onNicknameReview"
          @confirm="onNicknameConfirm"
        />
        <!-- #endif -->
        <!-- #ifndef MP-WEIXIN -->
        <input
          type="text"
          :value="nickname"
          :disabled="submitting"
          :maxlength="-1"
          :adjust-position="true"
          :cursor-spacing="24"
          confirm-type="done"
          placeholder="输入社区展示昵称"
          placeholder-class="text-subtle"
          class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
          @input="onNicknameInput"
          @focus="nicknameFocused = true"
          @blur="onNicknameBlur"
          @confirm="onNicknameConfirm"
        />
        <!-- #endif -->
      </view>

      <text v-if="isNicknameOverLimit" class="text-xs leading-normal text-danger">
        昵称长度不能超过 {{ maxLength }} 个字符
      </text>
    </view>

    <view v-if="errorMessage" class="rounded-xl border border-danger bg-canvas px-3.5 py-2.5">
      <text class="text-xs leading-relaxed text-danger">{{ errorMessage }}</text>
    </view>

    <view class="flex flex-col gap-3 pt-1">
      <AppButton
        variant="primary"
        size="lg"
        :block="true"
        :loading="submitting"
        @click="emit('submit')"
      >
        保存并进入
      </AppButton>

      <AppButton
        variant="secondary"
        size="md"
        :block="true"
        :disabled="submitting"
        @click="emit('skip')"
      >
        暂不设置，直接进入
      </AppButton>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppButton from '@/components/AppButton.vue'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  avatarUrl?: string
  avatarInitial?: string
  hasSelectedAvatar?: boolean
  nickname: string
  nicknameLength: number
  isNicknameOverLimit: boolean
  maxLength?: number
  submitting?: boolean
  errorMessage?: string
}

const props = withDefaults(defineProps<Props>(), {
  avatarUrl: '',
  avatarInitial: '微',
  hasSelectedAvatar: false,
  maxLength: 50,
  submitting: false,
  errorMessage: '',
})

const emit = defineEmits<{
  'choose-avatar': [filePath: string]
  'update:nickname': [value: string]
  'nickname-review': [passed: boolean]
  submit: []
  skip: []
}>()

const nicknameFocused = ref(false)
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
    'avatar-choose-btn flex min-h-[128rpx] w-full flex-row items-center justify-between gap-3 rounded-xl border border-line-warm bg-surface-pure px-4 py-3 text-left transition-opacity',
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
    props.isNicknameOverLimit
      ? 'border-danger'
      : nicknameFocused.value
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

function onNicknameConfirm(event: unknown): void {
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
