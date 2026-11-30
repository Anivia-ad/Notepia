<template>
  <view
    class="inline-flex min-h-[88rpx] shrink-0 flex-row items-center gap-0.5 rounded-lg bg-surface-sand p-[6rpx]"
  >
    <view :class="itemClass(modelValue === 'latest')" @tap="handleSelect('latest')">
      <text>最新</text>
    </view>
    <view :class="itemClass(modelValue === 'popular')" @tap="handleSelect('popular')">
      <text>最热</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { NoteSort } from '@/types/note'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  modelValue: NoteSort
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: NoteSort]
  change: [value: NoteSort]
}>()

function itemClass(active: boolean): string {
  const base =
    'inline-flex min-h-[76rpx] items-center justify-center rounded-md px-3 text-xs active:opacity-80'
  return active
    ? `${base} border border-warm bg-surface-pure font-medium text-ink`
    : `${base} font-medium text-muted`
}

function handleSelect(next: NoteSort): void {
  if (props.modelValue !== next) {
    emit('update:modelValue', next)
  }
  emit('change', next)
}
</script>
