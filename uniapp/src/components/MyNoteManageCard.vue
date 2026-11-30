<template>
  <AppCard padding="md">
    <view class="flex flex-col">
      <view class="flex flex-col gap-2.5 active:opacity-80" @tap="handleOpenTap">
        <view class="line-clamp-2 text-base font-medium leading-snug text-ink">
          <text>{{ note.title }}</text>
        </view>
        <view class="flex flex-row flex-wrap items-center justify-between gap-2">
          <AppTag variant="sand" size="sm">{{ courseLabel }}</AppTag>
          <view class="flex flex-row flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
            <view class="flex flex-row items-center gap-1">
              <image src="/static/icons/eye.png" mode="aspectFit" class="h-3.5 w-3.5" />
              <text class="tabular-nums">{{ formattedViews }}</text>
            </view>
            <text>{{ formattedDate }}</text>
          </view>
        </view>
      </view>

      <view class="my-3 h-[1px] bg-line" />

      <view class="flex flex-row flex-wrap items-center justify-end gap-3" @tap.stop>
        <view
          :aria-disabled="deleting"
          :class="editButtonClass"
          @tap.stop="handleEditTap"
        >
          <text>编辑</text>
        </view>

        <view
          :aria-disabled="deleting"
          :class="deleteButtonClass"
          @tap.stop="handleDeleteTap"
        >
          <text>{{ deleting ? '删除中...' : '删除' }}</text>
        </view>
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppCard from '@/components/AppCard.vue'
import AppTag from '@/components/AppTag.vue'
import type { NoteListItem } from '@/types/note'
import { formatCompactNumber, formatDisplayDate } from '@/utils/format'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  note: NoteListItem
  deleting?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  deleting: false,
})

const emit = defineEmits<{
  open: [noteId: number]
  edit: [noteId: number]
  delete: [note: NoteListItem]
}>()

const courseLabel = computed(() => props.note.courseName?.trim() || '未分类课程')
const formattedViews = computed(() => formatCompactNumber(props.note.viewCount))
const formattedDate = computed(() => formatDisplayDate(props.note.createTime))
const editButtonClass = computed(() => {
  const base =
    'inline-flex min-h-[88rpx] items-center justify-center rounded-lg border border-line-warm bg-surface-sand px-4 text-xs font-medium text-ink-charcoal transition-opacity'
  return `${base} ${props.deleting ? 'opacity-50' : 'active:opacity-80'}`
})
const deleteButtonClass = computed(() => {
  const base =
    'inline-flex min-h-[88rpx] items-center justify-center rounded-lg border border-danger bg-surface px-4 text-xs font-medium text-danger transition-opacity'
  return `${base} ${props.deleting ? 'opacity-50' : 'active:opacity-80'}`
})

function handleOpenTap(): void {
  if (props.deleting) {
    return
  }
  emit('open', props.note.id)
}

function handleEditTap(): void {
  if (props.deleting) {
    return
  }
  emit('edit', props.note.id)
}

function handleDeleteTap(): void {
  if (props.deleting) {
    return
  }
  emit('delete', props.note)
}
</script>
