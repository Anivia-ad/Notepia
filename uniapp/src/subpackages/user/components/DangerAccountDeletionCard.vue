<template>
  <AppCard padding="lg" custom-class="border-danger">
    <view class="flex flex-col gap-4">
      <view v-if="!expanded" class="flex flex-row items-center justify-between gap-3">
        <view class="flex min-w-0 flex-1 flex-col gap-1">
          <text class="text-base font-medium text-danger">注销账号</text>
          <text class="text-xs leading-relaxed text-muted">
            永久删除账号及所有个人笔记，操作不可恢复
          </text>
        </view>
        <view
          class="inline-flex min-h-[88rpx] shrink-0 items-center justify-center rounded-xl border border-danger bg-surface px-4 text-sm font-medium text-danger active:opacity-80"
          @tap="emit('open')"
        >
          <text>申请注销</text>
        </view>
      </view>

      <template v-else>
        <view class="flex flex-col gap-1">
          <text class="text-base font-medium text-danger">危险操作 · 注销账号</text>
          <text class="text-xs leading-relaxed text-muted">
            注销后将永久清空你的账号档案、已发布的全部笔记与评论，以及本机暂存的草稿，无法找回。
          </text>
        </view>

        <view class="flex flex-col gap-1.5 rounded-xl border border-line-warm bg-canvas p-3.5">
          <text class="text-xs font-medium text-ink">注销将不可逆地删除以下内容：</text>
          <text class="text-xs leading-relaxed text-muted"
            >1. 个人账号信息、昵称、简介与绑定邮箱</text
          >
          <text class="text-xs leading-relaxed text-muted"
            >2. 本人发布的全部课程笔记与关联评论</text
          >
          <text class="text-xs leading-relaxed text-muted">3. 当前设备中暂存的笔记编辑草稿</text>
        </view>

        <view class="flex flex-col gap-1.5">
          <text class="text-sm font-medium text-ink">验证当前账号密码</text>
          <view :class="passwordInputBoxClass">
            <input
              :value="password"
              password
              :disabled="deleting"
              :maxlength="PASSWORD_MAX_LENGTH"
              :adjust-position="true"
              :cursor-spacing="24"
              confirm-type="done"
              placeholder="请输入当前登录密码以确认"
              placeholder-class="text-subtle"
              class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
              @input="emit('update:password', readInputValue($event))"
              @focus="passwordFocused = true"
              @blur="passwordFocused = false"
            />
          </view>
          <text v-if="error" class="text-xs leading-normal text-danger">{{ error }}</text>
        </view>

        <view class="flex flex-row items-center gap-3 pt-1">
          <AppButton
            variant="secondary"
            size="md"
            custom-class="flex-1"
            :disabled="deleting"
            @click="emit('cancel')"
          >
            暂不注销
          </AppButton>
          <AppButton
            variant="danger"
            size="md"
            custom-class="flex-1"
            :loading="deleting"
            @click="emit('confirm')"
          >
            确认永久注销
          </AppButton>
        </view>
      </template>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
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
  expanded: boolean
  password: string
  error?: string
  deleting?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  error: '',
  deleting: false,
})

const emit = defineEmits<{
  open: []
  cancel: []
  'update:password': [value: string]
  confirm: []
}>()

const passwordFocused = ref(false)

const passwordInputBoxClass = computed(() => {
  const base = 'rounded-xl border bg-surface-pure px-3.5 transition-colors'
  const borderClass = props.error
    ? 'border-danger'
    : passwordFocused.value
      ? 'border-focus'
      : 'border-line-warm'
  return props.deleting ? `${base} ${borderClass} opacity-60` : `${base} ${borderClass}`
})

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
