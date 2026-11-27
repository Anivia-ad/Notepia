<template>
  <view
    class="flex min-h-screen flex-col gap-4 bg-canvas px-4 pb-[calc(32rpx+env(safe-area-inset-bottom))] pt-4 text-ink"
  >
    <AppEmptyState
      v-if="invalidId || detailNotFound"
      title="未找到该笔记"
      description="笔记链接无效或已被删除，返回笔记广场继续浏览。"
      :action-text="canNavigateBack ? '返回上一页' : '返回笔记广场'"
      @action="handleGoBack"
    />

    <template v-else-if="detailLoading && !note">
      <AppCard padding="md">
        <view class="flex flex-col gap-4">
          <view class="flex flex-col gap-3">
            <view class="h-6 w-20 rounded-full bg-surface-sand" />
            <view class="h-7 w-11/12 rounded-md bg-surface-sand" />
            <view class="h-7 w-3/5 rounded-md bg-surface-sand" />
            <view class="h-4 w-48 rounded-md bg-surface-sand" />
          </view>
          <view class="flex flex-col gap-2.5 border-t border-line pt-4">
            <view class="h-4 w-full rounded-md bg-surface-sand" />
            <view class="h-4 w-11/12 rounded-md bg-surface-sand" />
            <view class="h-4 w-4/5 rounded-md bg-surface-sand" />
            <view class="h-4 w-full rounded-md bg-surface-sand" />
            <view class="h-4 w-2/3 rounded-md bg-surface-sand" />
          </view>
        </view>
      </AppCard>
    </template>

    <AppEmptyState
      v-else-if="detailError && !note"
      title="笔记加载失败"
      :description="detailError"
      action-text="重新加载"
      @action="handleRetryAll"
    />

    <template v-else-if="note">
      <AppCard padding="md">
        <view class="flex flex-col gap-4">
          <view class="flex flex-col gap-3">
            <AppTag variant="sand" size="sm" custom-class="self-start">
              {{ courseLabel }}
            </AppTag>

            <text selectable class="break-words text-[40rpx] font-medium leading-[1.3] text-ink">
              {{ note.title }}
            </text>

            <view
              class="flex flex-row flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-subtle"
            >
              <view class="flex flex-row items-center gap-1.5">
                <view
                  class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-sand"
                >
                  <text class="text-[20rpx] font-medium text-ink-charcoal">
                    {{ authorInitial }}
                  </text>
                </view>
                <text class="text-ink-charcoal">{{ authorName }}</text>
              </view>

              <view class="flex flex-row items-center gap-1">
                <text>{{ formattedPublishTime }}</text>
                <text v-if="editedBadge">{{ editedBadge }}</text>
              </view>

              <view class="flex flex-row items-center gap-1">
                <image src="/static/icons/eye.png" mode="aspectFit" class="h-3.5 w-3.5" />
                <text>{{ formattedViewCount }}</text>
              </view>
            </view>
          </view>

          <view
            v-if="canShowActionBar"
            class="flex flex-row flex-wrap items-center gap-3 border-t border-line pt-3"
          >
            <AppButton
              variant="secondary"
              size="md"
              custom-class="flex-1 min-w-[240rpx]"
              @click="handleAiAssistantTap"
            >
              AI 学习助手 · 即将上线
            </AppButton>
            <AppButton
              v-if="canShowEditAction"
              variant="surface"
              size="md"
              custom-class="shrink-0"
              @click="handleEditNoteTap"
            >
              编辑笔记 · 即将上线
            </AppButton>
          </view>

          <view class="border-t border-line pt-4">
            <MarkdownRenderer :content="note.content" variant="article" :selectable="true" />
          </view>
        </view>
      </AppCard>

      <NoteCommentSection
        :comments="comments"
        :note-author-id="note.userId"
        :comments-loading="commentsLoading"
        :comments-error="commentsError"
        :is-logged-in="isLoggedIn"
        :current-user-display-name="currentUserDisplayName"
        :draft="commentDraft"
        :draft-length="draftLength"
        :is-over-limit="isDraftOverLimit"
        :submitting="commentSubmitting"
        :submit-error="commentSubmitError"
        :draft-preserved-notice="commentDraftPreservedNotice"
        @update:draft="handleDraftChange"
        @submit="handleSubmitComment"
        @retry="handleRetryComments"
        @request-login="handleRequestLoginForComment"
      />
    </template>
  </view>
</template>

<script setup lang="ts">
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppTag from '@/components/AppTag.vue'
import MarkdownRenderer from './components/MarkdownRenderer.vue'
import NoteCommentSection from './components/NoteCommentSection.vue'
import { useNoteDetailPage } from './composables/useNoteDetailPage'

const {
  invalidId,
  note,
  detailLoading,
  detailError,
  detailNotFound,
  comments,
  commentsLoading,
  commentsError,
  commentDraft,
  commentSubmitting,
  commentSubmitError,
  commentDraftPreservedNotice,
  isLoggedIn,
  currentUserDisplayName,
  canShowActionBar,
  canShowEditAction,
  courseLabel,
  authorName,
  authorInitial,
  formattedPublishTime,
  editedBadge,
  formattedViewCount,
  draftLength,
  isDraftOverLimit,
  canNavigateBack,
  handleLoad,
  handleShow,
  handleRetryAll,
  handleRetryComments,
  handleGoBack,
  handleRequestLoginForComment,
  handleDraftChange,
  handleSubmitComment,
  handleAiAssistantTap,
  handleEditNoteTap,
  handleUnload,
} = useNoteDetailPage()

onLoad((options) => {
  handleLoad(options)
})

onShow(() => {
  handleShow()
})

onUnload(() => {
  handleUnload()
})
</script>
