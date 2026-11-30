<template>
  <view class="rounded-xl border border-line-warm bg-surface px-2 py-1.5">
    <scroll-view scroll-x :show-scrollbar="false" class="w-full whitespace-nowrap">
      <view class="inline-flex flex-row items-center gap-2 py-0.5">
        <view
          v-for="item in MARKDOWN_TOOLBAR_ITEMS"
          :key="item.id"
          :aria-label="item.ariaLabel"
          :aria-disabled="disabled"
          :class="itemClasses"
          @tap="handleItemTap(item.id)"
        >
          <text class="text-xs font-medium text-ink">{{ item.icon }}</text>
          <text class="text-xs text-ink-charcoal">{{ item.label }}</text>
        </view>
      </view>
    </scroll-view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { MARKDOWN_TOOLBAR_ITEMS, type MarkdownToolbarActionId } from '../utils/markdownToolbar'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
})

const emit = defineEmits<{
  action: [id: MarkdownToolbarActionId]
}>()

const itemClasses = computed(() => [
  'inline-flex min-h-[88rpx] min-w-[88rpx] shrink-0 flex-row items-center justify-center gap-1 rounded-lg border border-warm bg-surface-sand px-3 transition-opacity',
  props.disabled ? 'opacity-50' : 'active:opacity-80',
])

function handleItemTap(actionId: MarkdownToolbarActionId): void {
  if (props.disabled) {
    return
  }
  emit('action', actionId)
}
</script>
