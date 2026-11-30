<template>
  <AppCard
    padding="md"
    :elevated="true"
    :interactive="true"
    :custom-class="customClass"
    @click="emit('select', note.id)"
  >
    <view class="flex flex-col gap-2">
      <view class="line-clamp-2 text-base font-medium leading-snug text-ink">
        <text
          v-for="(seg, idx) in titleSegments"
          :key="idx"
          :class="seg.matched ? 'font-medium text-brand' : ''"
        >
          {{ seg.text }}
        </text>
      </view>
      <view v-if="trimmedSnippet" class="rounded-lg bg-canvas px-2.5 py-2">
        <view class="line-clamp-2 text-xs leading-relaxed text-muted">
          <text
            v-for="(seg, idx) in snippetSegments"
            :key="idx"
            :class="seg.matched ? 'font-medium text-brand' : ''"
          >
            {{ seg.text }}
          </text>
        </view>
      </view>
      <view class="flex flex-row flex-wrap items-center justify-between gap-2 pt-0.5">
        <AppTag variant="sand" size="sm">{{ courseLabel }}</AppTag>
        <view class="flex flex-row flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
          <view class="inline-flex flex-row items-center">
            <text
              v-for="(seg, idx) in authorSegments"
              :key="idx"
              :class="seg.matched ? 'font-medium text-brand' : ''"
            >
              {{ seg.text }}
            </text>
          </view>
          <view :class="viewsClass">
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
import { splitHighlightSegments } from '@/utils/courseDiscovery'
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
  highlightQuery?: string
  highlightViews?: boolean
  customClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  snippet: '',
  highlightQuery: '',
  highlightViews: false,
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

const titleSegments = computed(() => splitHighlightSegments(props.note.title, props.highlightQuery))
const snippetSegments = computed(() =>
  splitHighlightSegments(trimmedSnippet.value, props.highlightQuery),
)
const authorSegments = computed(() =>
  splitHighlightSegments(authorName.value, props.highlightQuery),
)

const viewsClass = computed(() => {
  const base = 'flex flex-row items-center gap-1'
  return props.highlightViews && props.note.viewCount > 0 ? `${base} font-medium text-brand` : base
})
</script>
