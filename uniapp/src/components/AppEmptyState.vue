<template>
  <view :class="containerClasses">
    <text class="text-base font-medium text-ink">
      {{ title }}
    </text>
    <text v-if="description" class="text-center text-sm leading-relaxed text-muted">
      {{ description }}
    </text>
    <AppButton
      v-if="actionText"
      variant="secondary"
      size="md"
      custom-class="mt-2"
      @click="emit('action')"
    >
      {{ actionText }}
    </AppButton>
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
  title: string
  description?: string
  actionText?: string
  customClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  description: '',
  actionText: '',
  customClass: '',
})

const emit = defineEmits<{
  action: []
}>()

const containerClasses = computed(() => [
  'flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface px-6 py-8',
  props.customClass,
])
</script>
