<template>
  <AppCard padding="md">
    <view class="flex flex-col gap-4">
      <view class="flex flex-row items-baseline justify-between gap-3">
        <view class="flex flex-col gap-0.5">
          <text class="text-base font-medium text-ink">评论区</text>
          <text class="text-xs text-muted">围绕这篇笔记展开补充与交流</text>
        </view>
        <text class="shrink-0 text-xs text-subtle">{{ comments.length }} 条评论</text>
      </view>

      <view
        v-if="!isLoggedIn"
        class="flex flex-col gap-3 rounded-xl border border-line-warm bg-canvas p-3"
      >
        <text class="text-sm leading-relaxed text-muted">
          登录后可发表评论，与同学交流学习心得
        </text>
        <view class="flex flex-row items-center gap-3">
          <view
            class="flex min-h-[88rpx] min-w-0 flex-1 items-center rounded-xl border border-line-warm bg-surface px-3.5 active:opacity-80"
            @tap="emit('requestLogin')"
          >
            <text class="truncate text-sm text-subtle">点击登录后发表评论...</text>
          </view>
          <AppButton
            variant="secondary"
            size="sm"
            custom-class="shrink-0"
            @click="emit('requestLogin')"
          >
            去登录
          </AppButton>
        </view>
      </view>

      <view v-else class="flex flex-col gap-2.5">
        <text class="text-xs text-subtle">
          当前发言身份：<text class="font-medium text-ink-charcoal">{{
            currentUserDisplayName
          }}</text>
        </text>

        <view :class="composerBoxClasses">
          <textarea
            :value="draft"
            :disabled="submitting"
            :adjust-position="true"
            :cursor-spacing="24"
            :show-confirm-bar="false"
            :maxlength="-1"
            placeholder="写下你的补充、勘误或问题"
            placeholder-class="text-subtle"
            class="h-[180rpx] w-full text-sm leading-relaxed text-ink"
            @input="handleTextareaInput"
            @focus="isFocused = true"
            @blur="isFocused = false"
          />
        </view>

        <view v-if="isOverLimit || submitError || draftPreservedNotice" class="flex flex-col gap-1">
          <text v-if="isOverLimit" class="text-xs leading-normal text-danger">
            评论内容不能超过 {{ COMMENT_MAX_LENGTH }} 字
          </text>
          <text v-else-if="submitError" class="text-xs leading-normal text-danger">
            {{ submitError }}
          </text>
          <text
            v-if="draftPreservedNotice && !isOverLimit"
            class="text-xs leading-normal text-muted"
          >
            已为你保留输入内容，修改后可重新提交。
          </text>
        </view>

        <view class="flex flex-row items-center justify-between gap-3 pt-0.5">
          <text :class="draftCounterClass">
            {{ draftLength }}/{{ COMMENT_MAX_LENGTH }}
          </text>
          <AppButton variant="primary" size="md" :loading="submitting" @click="emit('submit')">
            发送评论
          </AppButton>
        </view>
      </view>

      <view class="border-t border-line pt-3">
        <view v-if="commentsLoading && comments.length === 0" class="flex flex-col gap-3">
          <view v-for="item in COMMENT_SKELETON_COUNT" :key="item" class="flex flex-col gap-2 py-2">
            <view class="flex flex-row items-center justify-between gap-2">
              <view class="flex flex-row items-center gap-2">
                <view class="h-6 w-6 rounded-full bg-surface-sand" />
                <view class="h-4 w-24 rounded-md bg-surface-sand" />
              </view>
              <view class="h-3.5 w-24 rounded-md bg-surface-sand" />
            </view>
            <view class="h-4 w-11/12 rounded-md bg-surface-sand" />
            <view class="h-4 w-3/4 rounded-md bg-surface-sand" />
          </view>
        </view>

        <AppEmptyState
          v-else-if="commentsError && comments.length === 0"
          title="评论加载失败"
          description="请检查网络后重试，不影响继续阅读笔记正文。"
          action-text="重新加载"
          @action="emit('retry')"
        />

        <view
          v-else-if="comments.length === 0"
          class="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-4 py-6"
        >
          <text class="text-sm font-medium text-ink">暂无评论</text>
          <text class="text-center text-xs leading-relaxed text-muted">
            写下你的补充或疑问，开启这条笔记的讨论。
          </text>
        </view>

        <view v-else class="flex flex-col">
          <view
            v-for="(comment, index) in comments"
            :key="comment.id"
            :class="commentItemClass(index)"
          >
            <view class="flex flex-row items-center justify-between gap-2">
              <view class="flex min-w-0 flex-row items-center gap-2">
                <view
                  class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-sand"
                >
                  <text class="text-xs font-medium text-ink-charcoal">
                    {{ getAvatarInitial(formatCommentAuthor(comment)) }}
                  </text>
                </view>
                <text class="truncate text-sm font-medium text-ink">
                  {{ formatCommentAuthor(comment) }}
                </text>
                <AppTag v-if="comment.userId === noteAuthorId" variant="subtle" size="sm">
                  作者
                </AppTag>
              </view>
              <text class="shrink-0 text-xs text-subtle">
                {{ formatDetailDateTime(comment.createTime) }}
              </text>
            </view>
            <text
              selectable
              class="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink"
            >
              {{ comment.content }}
            </text>
          </view>
        </view>
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppTag from '@/components/AppTag.vue'
import type { CommentItem } from '@/types/comment'
import { formatAuthorName } from '@/utils/format'
import { COMMENT_MAX_LENGTH } from '../utils/commentValidation'
import { formatDetailDateTime, getAvatarInitial } from '../utils/noteDetailFormat'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

const COMMENT_SKELETON_COUNT = 3

interface Props {
  comments: CommentItem[]
  noteAuthorId: number
  commentsLoading: boolean
  commentsError: string
  isLoggedIn: boolean
  currentUserDisplayName: string
  draft: string
  draftLength: number
  isOverLimit: boolean
  submitting: boolean
  submitError: string
  draftPreservedNotice: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:draft': [value: string]
  submit: []
  retry: []
  requestLogin: []
}>()

const isFocused = ref(false)

watch(
  () => props.submitting,
  (submitting) => {
    if (submitting) {
      isFocused.value = false
    }
  },
)

const draftCounterClass = computed(
  () => `text-xs ${props.isOverLimit ? 'font-medium text-danger' : 'text-subtle'}`,
)

function commentItemClass(index: number): string {
  const borderClass = index < props.comments.length - 1 ? 'border-b border-line' : ''
  return borderClass ? `flex flex-col gap-2 py-3.5 ${borderClass}` : 'flex flex-col gap-2 py-3.5'
}

const composerBoxClasses = computed(() => [
  'rounded-xl border bg-surface-pure px-3.5 py-2.5 transition-colors',
  props.isOverLimit || props.submitError
    ? 'border-danger'
    : isFocused.value
      ? 'border-focus'
      : 'border-line-warm',
  props.submitting ? 'opacity-60' : '',
])

function handleTextareaInput(event: unknown): void {
  const payload = event as {
    detail?: { value?: unknown }
    target?: { value?: unknown }
  }
  const value = payload?.detail?.value ?? payload?.target?.value
  emit('update:draft', typeof value === 'string' ? value : '')
}

function formatCommentAuthor(comment: CommentItem): string {
  return formatAuthorName(comment)
}
</script>
