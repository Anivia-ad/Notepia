<template>
  <AppCard
    padding="md"
    :interactive="true"
    :custom-class="customClass"
    @click="emit('select', note.id)"
  >
    <view class="flex flex-col gap-2.5">
      <view class="line-clamp-2 text-base font-medium leading-snug text-ink">
        <text>{{ note.title }}</text>
      </view>
      <view v-if="trimmedSnippet" class="rounded-lg bg-canvas px-3 py-2">
        <view class="line-clamp-2 text-sm leading-relaxed text-muted">
          <text>{{ trimmedSnippet }}</text>
        </view>
      </view>
      <view class="flex flex-row flex-wrap items-center justify-between gap-2 pt-0.5">
        <AppTag variant="sand" size="sm">{{ courseLabel }}</AppTag>
        <view class="flex flex-row flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
          <text>{{ authorName }}</text>
          <view class="flex flex-row items-center gap-1">
            <image src="/static/icons/eye.png" mode="aspectFit" class="h-3.5 w-3.5" />
            <text>{{ formattedViews }}</text>
          </view>
          <text>{{ formattedDate }}</text>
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
import { formatAuthorName, formatCompactNumber, formatDisplayDate } from '@/utils/format'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  note: NoteListItem
  snippet?: string
  customClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  snippet: '',
  customClass: '',
})

const emit = defineEmits<{
  select: [noteId: number]
}>()

const courseLabel = computed(() => props.note.courseName?.trim() || '未分类课程')
const authorName = computed(() => formatAuthorName(props.note))
const formattedViews = computed(() => formatCompactNumber(props.note.viewCount))
const formattedDate = computed(() => formatDisplayDate(props.note.createTime))
const trimmedSnippet = computed(() => props.snippet.trim())
</script>
