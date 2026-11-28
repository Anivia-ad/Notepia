<template>
  <view :class="containerClasses">
    <text class="text-base font-medium text-ink">
      {{ title }}
    </text>
    <text v-if="description" class="text-center text-sm leading-relaxed text-muted">
      {{ description }}
    </text>
    <view
      v-if="actionText || secondaryActionText"
      class="mt-2 flex flex-row flex-wrap items-center justify-center gap-2.5"
    >
      <AppButton v-if="actionText" :variant="actionVariant" size="md" @click="emit('action')">
        {{ actionText }}
      </AppButton>
      <AppButton
        v-if="secondaryActionText"
        variant="secondary"
        size="md"
        @click="emit('secondary-action')"
      >
        {{ secondaryActionText }}
      </AppButton>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/AppButton.vue'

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
  actionVariant?: 'primary' | 'secondary'
  secondaryActionText?: string
  customClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  description: '',
  actionText: '',
  actionVariant: 'secondary',
  secondaryActionText: '',
  customClass: '',
})

const emit = defineEmits<{
  action: []
  'secondary-action': []
}>()

const containerClasses = computed(() => [
  'flex flex-col items-center justify-center gap-2 rounded-2xl border border-line-warm bg-surface px-6 py-8',
  props.customClass,
])
</script>
