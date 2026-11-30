<template>
  <view :class="buttonClasses" :aria-disabled="disabled || loading" @tap="handleTap">
    <text v-if="loading" class="font-medium leading-none">处理中...</text>
    <text v-else class="font-medium leading-none"><slot /></text>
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

type ButtonVariant = 'primary' | 'secondary' | 'surface' | 'dark' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

interface Props {
  variant?: ButtonVariant
  size?: ButtonSize
  disabled?: boolean
  loading?: boolean
  block?: boolean
  customClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'primary',
  size: 'md',
  disabled: false,
  loading: false,
  block: false,
  customClass: '',
})

const emit = defineEmits<{
  click: []
}>()

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-surface rounded-xl border border-brand',
  secondary: 'bg-surface-sand text-ink-charcoal rounded-lg border border-warm',
  surface: 'bg-surface-pure text-ink rounded-xl border border-line-warm',
  dark: 'bg-ink text-surface rounded-xl border border-ink',
  danger: 'bg-danger text-surface rounded-xl border border-danger',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[88rpx] px-3 py-1.5 text-xs',
  md: 'min-h-[88rpx] px-4 py-2 text-sm',
  lg: 'min-h-[96rpx] px-5 py-3 text-base',
}

const buttonClasses = computed(() => [
  'items-center justify-center transition-opacity',
  props.block ? 'flex w-full' : 'inline-flex',
  VARIANT_CLASSES[props.variant],
  SIZE_CLASSES[props.size],
  props.disabled || props.loading ? 'opacity-50' : 'active:opacity-80',
  props.customClass,
])

function handleTap(): void {
  if (props.disabled || props.loading) {
    return
  }
  emit('click')
}
</script>
