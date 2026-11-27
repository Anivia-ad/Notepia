<template>
  <view class="min-h-screen bg-canvas px-4 pb-[env(safe-area-inset-bottom)] pt-4 text-ink">
    <view class="flex flex-col gap-4 pb-6">
      <view class="flex flex-col gap-1.5">
        <view class="flex flex-row items-center justify-between gap-3">
          <view class="flex min-w-0 flex-col gap-1">
            <AppTag variant="sand" size="sm" custom-class="self-start">Notepia · 笔记广场</AppTag>
            <text class="text-xl font-medium text-ink">校园 Markdown 笔记</text>
          </view>
          <AppButton variant="primary" size="sm" custom-class="shrink-0" @click="handlePublishNote">
            发布笔记
          </AppButton>
        </view>
        <text class="text-sm leading-relaxed text-muted">
          按课程浏览学习资料，或输入关键词全文检索笔记内容。
        </text>
      </view>

      <view
        class="flex flex-row items-center gap-2 rounded-xl border border-line-warm bg-surface px-3 py-1"
      >
        <image src="/static/icons/search.png" mode="aspectFit" class="h-4 w-4 shrink-0" />
        <input
          v-model="keyword"
          type="text"
          confirm-type="search"
          :maxlength="100"
          placeholder="搜索笔记标题、正文或作者"
          placeholder-class="text-subtle"
          class="h-[88rpx] min-h-[88rpx] flex-1 text-sm text-ink"
          @confirm="onInputConfirm"
        />
        <AppButton
          v-if="keyword.length > 0"
          variant="secondary"
          size="sm"
          custom-class="shrink-0"
          @click="handleClearSearch"
        >
          清空
        </AppButton>
        <AppButton
          variant="primary"
          size="sm"
          custom-class="shrink-0"
          @click="handleSearchSubmit()"
        >
          搜索
        </AppButton>
      </view>

      <scroll-view
        v-if="!isSearchActive"
        scroll-x
        scroll-with-animation
        :scroll-into-view="scrollIntoCourseId"
        :show-scrollbar="false"
        class="w-full whitespace-nowrap"
      >
        <view class="inline-flex flex-row items-center gap-2 py-0.5">
          <view
            id="course-pill-all"
            :class="filterPillClass(selectedCourseId === null)"
            @tap="handleSelectCourse(null)"
          >
            <text>全部课程</text>
          </view>
          <view
            v-for="course in courses"
            :id="`course-pill-${course.id}`"
            :key="course.id"
            :class="filterPillClass(selectedCourseId === course.id)"
            @tap="handleSelectCourse(course.id, course.name)"
          >
            <text>{{ course.name }}</text>
          </view>
        </view>
      </scroll-view>

      <view v-if="isSearchActive" class="flex flex-row items-center justify-between gap-2 px-1">
        <view class="flex flex-row items-center gap-2">
          <AppTag variant="brand" size="sm">全站搜索</AppTag>
          <text v-if="searchInitialized" class="text-xs text-subtle">
            找到 {{ searchTotal }} 篇相关笔记
          </text>
        </view>
        <view
          class="inline-flex min-h-[88rpx] items-center px-2 text-xs font-medium text-brand active:opacity-80"
          @tap="handleClearSearch"
        >
          <text>返回列表</text>
        </view>
      </view>

      <view v-else class="flex flex-row items-center justify-between gap-2 px-1">
        <view class="flex flex-row items-center gap-2">
          <text class="text-sm font-medium text-ink">{{ activeCourseName }}</text>
          <text v-if="noteInitialized" class="text-xs text-subtle">共 {{ noteTotal }} 篇</text>
        </view>
        <view
          v-if="selectedCourseId !== null"
          class="inline-flex min-h-[88rpx] items-center px-2 text-xs font-medium text-brand active:opacity-80"
          @tap="handleSelectCourse(null)"
        >
          <text>查看全部</text>
        </view>
      </view>

      <template v-if="isSearchActive">
        <view v-if="searchLoading && searchResults.length === 0" class="flex flex-col gap-3">
          <view
            v-for="item in SKELETON_COUNT"
            :key="item"
            class="flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-4"
          >
            <view class="h-5 w-4/5 rounded-md bg-surface-sand" />
            <view class="h-12 w-full rounded-lg bg-surface-sand" />
            <view class="flex flex-row items-center justify-between gap-2">
              <view class="h-6 w-20 rounded-full bg-surface-sand" />
              <view class="h-4 w-32 rounded-md bg-surface-sand" />
            </view>
          </view>
        </view>

        <AppEmptyState
          v-else-if="searchError && searchResults.length === 0"
          title="搜索失败"
          :description="searchError"
          action-text="重新搜索"
          @action="handleSearchSubmit()"
        />

        <AppEmptyState
          v-else-if="searchInitialized && !searchLoading && searchResults.length === 0"
          title="未找到相关笔记"
          description="换个关键词试试，或清空搜索继续浏览全部笔记。"
          action-text="清空搜索"
          @action="handleClearSearch"
        />

        <view v-else class="flex flex-col gap-3">
          <NoteCard
            v-for="item in searchResults"
            :key="item.note.id"
            :note="item.note"
            :snippet="item.snippet"
            @select="handleOpenNoteDetail"
          />

          <view class="flex flex-col items-center justify-center py-3">
            <text v-if="searchLoadingMore" class="text-xs text-subtle">
              正在加载更多搜索结果...
            </text>
            <view
              v-else-if="searchLoadMoreError"
              class="inline-flex min-h-[88rpx] items-center justify-center rounded-lg border border-line-warm bg-surface px-4 text-xs font-medium text-brand active:opacity-80"
              @tap="loadMoreSearch()"
            >
              <text>{{ formatLoadMoreRetryText(searchLoadMoreError) }}</text>
            </view>
            <text
              v-else-if="searchFinished && searchResults.length > 0"
              class="text-xs text-subtle"
            >
              没有更多了
            </text>
          </view>
        </view>
      </template>

      <template v-else>
        <view v-if="noteLoading && noteItems.length === 0" class="flex flex-col gap-3">
          <view
            v-for="item in SKELETON_COUNT"
            :key="item"
            class="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4"
          >
            <view class="h-5 w-4/5 rounded-md bg-surface-sand" />
            <view class="flex flex-row items-center justify-between gap-2">
              <view class="h-6 w-20 rounded-full bg-surface-sand" />
              <view class="h-4 w-36 rounded-md bg-surface-sand" />
            </view>
          </view>
        </view>

        <AppEmptyState
          v-else-if="noteError && noteItems.length === 0"
          title="笔记加载失败"
          :description="noteError"
          action-text="重新加载"
          @action="handleRetryNotes"
        />

        <AppEmptyState
          v-else-if="noteInitialized && !noteLoading && noteItems.length === 0"
          title="暂无笔记"
          :description="
            selectedCourseId !== null
              ? '该课程下还没有公开笔记，切换「全部课程」看看。'
              : '当前还没有公开笔记，请下拉刷新或稍后再试。'
          "
          :action-text="selectedCourseId !== null ? '查看全部课程' : '重新加载'"
          @action="selectedCourseId !== null ? handleSelectCourse(null) : handleRetryNotes()"
        />

        <view v-else class="flex flex-col gap-3">
          <NoteCard
            v-for="note in noteItems"
            :key="note.id"
            :note="note"
            @select="handleOpenNoteDetail"
          />

          <view class="flex flex-col items-center justify-center py-3">
            <text v-if="noteLoadingMore" class="text-xs text-subtle">正在加载更多笔记...</text>
            <view
              v-else-if="noteLoadMoreError"
              class="inline-flex min-h-[88rpx] items-center justify-center rounded-lg border border-line-warm bg-surface px-4 text-xs font-medium text-brand active:opacity-80"
              @tap="loadMoreNotes()"
            >
              <text>{{ formatLoadMoreRetryText(noteLoadMoreError) }}</text>
            </view>
            <text v-else-if="noteFinished && noteItems.length > 0" class="text-xs text-subtle">
              没有更多了
            </text>
          </view>
        </view>
      </template>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onPullDownRefresh, onReachBottom, onShow } from '@dcloudio/uni-app'
import AppButton from '@/components/AppButton.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppTag from '@/components/AppTag.vue'
import NoteCard from '@/components/NoteCard.vue'
import { formatLoadMoreRetryText, useNotesPage } from '@/composables/useNotesPage'

const SKELETON_COUNT = 4

const {
  courses,
  selectedCourseId,
  activeCourseName,
  scrollIntoCourseId,
  noteItems,
  noteTotal,
  noteLoading,
  noteLoadingMore,
  noteError,
  noteLoadMoreError,
  noteInitialized,
  noteFinished,
  loadMoreNotes,
  keyword,
  isSearchActive,
  searchResults,
  searchTotal,
  searchLoading,
  searchLoadingMore,
  searchError,
  searchLoadMoreError,
  searchInitialized,
  searchFinished,
  loadMoreSearch,
  handleSelectCourse,
  handleRetryNotes,
  handleSearchSubmit,
  handleClearSearch,
  handleOpenNoteDetail,
  handlePublishNote,
  handleShow,
  handlePullDownRefresh,
  handleReachBottom,
} = useNotesPage()

function filterPillClass(active: boolean): string {
  const base =
    'inline-flex min-h-[88rpx] shrink-0 items-center justify-center rounded-full border px-4 text-sm font-medium active:opacity-80'
  return active
    ? `${base} border-brand bg-brand text-surface`
    : `${base} border-line-warm bg-surface text-ink-charcoal`
}

function onInputConfirm(event: { detail?: { value?: string } }): void {
  const confirmed = typeof event?.detail?.value === 'string' ? event.detail.value : undefined
  handleSearchSubmit(confirmed)
}

onShow(() => {
  handleShow()
})

onPullDownRefresh(() => {
  return handlePullDownRefresh()
})

onReachBottom(() => {
  handleReachBottom()
})
</script>
