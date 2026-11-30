<template>
  <view :class="buttonClasses" :aria-disabled="isBusy" @tap="handleTap">
    <image src="../static/wechat-brand.png" mode="aspectFit" class="h-[36rpx] w-[36rpx] shrink-0" />
    <text class="text-base font-medium leading-none text-ink">
      {{ loading ? '微信登录中...' : '微信一键登录' }}
    </text>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  loading?: boolean
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  disabled: false,
})

const emit = defineEmits<{
  click: []
}>()

const isBusy = computed(() => props.loading || props.disabled)

const buttonClasses = computed(() =>
  [
    'flex min-h-[96rpx] w-full flex-row items-center justify-center gap-2 rounded-xl border border-line-warm bg-surface-pure px-5 transition-opacity',
    isBusy.value ? 'opacity-50' : 'active:opacity-80',
  ].join(' '),
)

function handleTap(): void {
  if (isBusy.value) {
    return
  }
  emit('click')
}
</script>
