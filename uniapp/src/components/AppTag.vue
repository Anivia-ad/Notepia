<template>
  <view :class="tagClasses">
    <text class="leading-none">
      <slot />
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

type TagVariant = 'sand' | 'brand' | 'subtle' | 'danger'
type TagSize = 'sm' | 'md'

interface Props {
  variant?: TagVariant
  size?: TagSize
  customClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'sand',
  size: 'sm',
  customClass: '',
})

const VARIANT_CLASSES: Record<TagVariant, string> = {
  sand: 'bg-surface-sand text-ink-charcoal border border-line-warm',
  brand: 'bg-brand text-surface border border-brand',
  subtle: 'bg-canvas text-muted border border-line-warm',
  danger: 'bg-danger text-surface border border-danger',
}

const SIZE_CLASSES: Record<TagSize, string> = {
  sm: 'px-2.5 py-1 text-xs',
  md: 'px-3 py-1.5 text-sm',
}

const tagClasses = computed(() => [
  'inline-flex items-center rounded-full font-medium',
  VARIANT_CLASSES[props.variant],
  SIZE_CLASSES[props.size],
  props.customClass,
])
</script>
