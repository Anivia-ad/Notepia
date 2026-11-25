<template>
  <view :class="cardClasses" @tap="handleTap">
    <slot />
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

type CardPadding = 'none' | 'sm' | 'md' | 'lg'

interface Props {
  padding?: CardPadding
  elevated?: boolean
  interactive?: boolean
  customClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  padding: 'md',
  elevated: false,
  interactive: false,
  customClass: '',
})

const emit = defineEmits<{
  click: []
}>()

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
}

const cardClasses = computed(() => [
  'bg-surface border border-line rounded-xl',
  PADDING_CLASSES[props.padding],
  props.elevated ? 'shadow-whisper' : '',
  props.interactive ? 'active:opacity-85' : '',
  props.customClass,
])

function handleTap(): void {
  if (!props.interactive) {
    return
  }
  emit('click')
}
</script>
