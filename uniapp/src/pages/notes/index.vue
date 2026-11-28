<template>
  <view class="min-h-screen bg-canvas pb-[env(safe-area-inset-bottom)] text-ink">
    <view
      class="sticky top-0 z-10 flex flex-col gap-2.5 border-b border-line bg-canvas px-3.5 pb-2.5 pt-1.5"
    >
      <view class="flex flex-row items-center gap-2">
        <view
          class="flex min-h-[88rpx] min-w-0 flex-1 flex-row items-center gap-2 rounded-xl border border-line-warm bg-surface px-3"
        >
          <image src="/static/icons/search.png" mode="aspectFit" class="h-4 w-4 shrink-0" />
          <input
            v-model="keyword"
            type="text"
            confirm-type="search"
            :maxlength="100"
            :placeholder="searchPlaceholder"
            placeholder-class="text-subtle"
            class="h-[88rpx] min-h-[88rpx] flex-1 text-sm text-ink"
            @confirm="onInputConfirm"
          />
          <view
            v-if="keyword.length > 0"
            class="inline-flex h-[64rpx] w-[64rpx] shrink-0 items-center justify-center rounded-full bg-surface-sand text-sm text-ink-charcoal active:opacity-80"
            @tap="handleClearSearch"
          >
            <text>×</text>
          </view>
        </view>

        <AppButton
          variant="primary"
          size="sm"
          custom-class="shrink-0 px-3.5"
          @click="handlePublishNote"
        >
          发布
        </AppButton>
      </view>

      <view class="flex flex-row items-center justify-between gap-2">
        <view class="flex min-w-0 flex-1 flex-row items-center gap-1.5">
          <view :class="courseTriggerClass" @tap="handleOpenCourseDrawer">
            <text class="truncate">{{ activeCourseName }}</text>
            <text class="shrink-0 text-xs">▾</text>
          </view>
          <view
            v-if="selectedCourseId !== null"
            class="inline-flex h-[88rpx] w-[72rpx] shrink-0 items-center justify-center rounded-lg bg-surface-sand text-sm font-medium text-ink-charcoal active:opacity-80"
            @tap="handleSelectCourse(null)"
          >
            <text>×</text>
          </view>
        </view>

        <NoteSortSegmented :model-value="sort" @change="handleChangeSort" />
      </view>
    </view>

    <view class="flex flex-col gap-2.5 px-3.5 pb-6 pt-2.5">
      <view class="flex flex-row items-center justify-between gap-2 px-0.5">
        <text class="min-w-0 flex-1 truncate text-xs text-muted">{{ contextSummary }}</text>

        <view
          v-if="isSearchActive && selectedCourseId !== null"
          class="inline-flex min-h-[64rpx] shrink-0 items-center px-1 text-xs font-medium text-brand active:opacity-80"
          @tap="handleExpandSearchToAllCourses"
        >
          <text>搜全站</text>
        </view>
        <view
          v-else-if="isSearchActive"
          class="inline-flex min-h-[64rpx] shrink-0 items-center px-1 text-xs font-medium text-brand active:opacity-80"
          @tap="handleClearSearch"
        >
          <text>清空</text>
        </view>
        <view
          v-else-if="selectedCourseId !== null"
          class="inline-flex min-h-[64rpx] shrink-0 items-center px-1 text-xs font-medium text-brand active:opacity-80"
          @tap="handleSelectCourse(null)"
        >
          <text>看全站</text>
        </view>
      </view>

      <template v-if="isSearchActive">
        <view v-if="searchLoading && searchResults.length === 0" class="flex flex-col gap-2.5">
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
          :title="
            selectedCourseId !== null ? `该课程下未找到「${trimmedKeyword}」` : '未找到相关笔记'
          "
          :description="
            selectedCourseId !== null
              ? `「${activeCourseName}」下暂无匹配结果，可一键扩大到全部课程中搜索。`
              : '换个关键词试试，或清空搜索继续浏览全部课程笔记。'
          "
          :action-text="selectedCourseId !== null ? '在全部课程中搜索' : '清空搜索'"
          action-variant="primary"
          :secondary-action-text="selectedCourseId !== null ? '清空关键词' : ''"
          @action="
            selectedCourseId !== null ? handleExpandSearchToAllCourses() : handleClearSearch()
          "
          @secondary-action="handleClearSearch"
        />

        <view v-else class="flex flex-col gap-2.5">
          <NoteCard
            v-for="item in searchResults"
            :key="item.note.id"
            :note="item.note"
            :snippet="item.snippet"
            :highlight-query="trimmedKeyword"
            :highlight-views="sort === 'popular'"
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
        <view
          v-if="(noteLoading || !noteInitialized) && noteItems.length === 0 && !noteError"
          class="flex flex-col gap-2.5"
        >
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
          :title="selectedCourseId !== null ? `「${activeCourseName}」暂无公开笔记` : '暂无笔记'"
          :description="
            selectedCourseId !== null
              ? '还没有同学分享这门课的资料，欢迎发布第一篇。'
              : '当前还没有公开笔记，请下拉刷新或稍后再试。'
          "
          :action-text="selectedCourseId !== null ? '去发布第一篇' : '重新加载'"
          :action-variant="selectedCourseId !== null ? 'primary' : 'secondary'"
          :secondary-action-text="selectedCourseId !== null ? '查看全部课程' : ''"
          @action="selectedCourseId !== null ? handlePublishNote() : handleRetryNotes()"
          @secondary-action="handleSelectCourse(null)"
        />

        <view v-else class="flex flex-col gap-2.5">
          <NoteCard
            v-for="note in noteItems"
            :key="note.id"
            :note="note"
            :highlight-views="sort === 'popular'"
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

    <CoursePickerDrawer
      :visible="drawerOpen"
      :courses="courses"
      :selected-course-id="selectedCourseId"
      :total-note-count="totalNoteCountFromCourses"
      :loading="coursesLoading"
      @close="handleCloseCourseDrawer"
      @retry="loadCourseOptions(true)"
      @select="handleSelectCourse"
    />
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { onHide, onPullDownRefresh, onReachBottom, onShow } from '@dcloudio/uni-app'
import AppButton from '@/components/AppButton.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import CoursePickerDrawer from '@/components/CoursePickerDrawer.vue'
import NoteCard from '@/components/NoteCard.vue'
import NoteSortSegmented from '@/components/NoteSortSegmented.vue'
import { formatLoadMoreRetryText, useNotesPage } from '@/composables/useNotesPage'

const SKELETON_COUNT = 4

const {
  courses,
  coursesLoading,
  selectedCourseId,
  activeCourseName,
  activeCourseDepartment,
  activeCourseDepartmentShort,
  searchPlaceholder,
  totalNoteCountFromCourses,
  sort,
  drawerOpen,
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
  loadCourseOptions,
  handleSelectCourse,
  handleChangeSort,
  handleExpandSearchToAllCourses,
  handleOpenCourseDrawer,
  handleCloseCourseDrawer,
  handleRetryNotes,
  handleSearchSubmit,
  handleClearSearch,
  handleOpenNoteDetail,
  handlePublishNote,
  handleShow,
  handlePullDownRefresh,
  handleReachBottom,
} = useNotesPage()

const trimmedKeyword = computed(() => keyword.value.trim())

const courseTriggerClass = computed(() => {
  const base =
    'inline-flex min-h-[88rpx] max-w-full min-w-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium active:opacity-80'
  return selectedCourseId.value !== null
    ? `${base} border-brand bg-brand-tint text-brand`
    : `${base} border-warm bg-surface text-ink`
})

const contextSummary = computed(() => {
  if (isSearchActive.value && selectedCourseId.value !== null) {
    const deptPart = activeCourseDepartmentShort.value
      ? ` · ${activeCourseDepartmentShort.value}`
      : ''
    const statusPart = searchInitialized.value
      ? `搜到 ${searchTotal.value} 篇`
      : searchError.value
        ? '搜索失败'
        : '搜索中...'
    return `在「${activeCourseName.value}${deptPart}」中${statusPart}`
  }
  if (isSearchActive.value) {
    const statusPart = searchInitialized.value
      ? ` · 共 ${searchTotal.value} 篇`
      : searchError.value
        ? ' · 搜索失败'
        : ' · 搜索中...'
    return `全站匹配“${trimmedKeyword.value}”${statusPart}`
  }
  if (selectedCourseId.value !== null) {
    const deptPart = activeCourseDepartment.value ? ` · ${activeCourseDepartment.value}` : ''
    const countPart = noteInitialized.value ? ` · ${noteTotal.value} 篇` : ''
    return `${activeCourseName.value}${deptPart}${countPart}`
  }
  const countPart = noteInitialized.value ? ` · 共 ${noteTotal.value} 篇笔记` : ''
  const sortPart = sort.value === 'popular' ? '按浏览热度' : '按最新发布'
  return `全部课程${countPart}（${sortPart}）`
})

function onInputConfirm(event: { detail?: { value?: string } }): void {
  const confirmed = typeof event?.detail?.value === 'string' ? event.detail.value : undefined
  handleSearchSubmit(confirmed)
}

onShow(() => {
  handleShow()
})

onHide(() => {
  handleCloseCourseDrawer()
})

onPullDownRefresh(() => {
  return handlePullDownRefresh()
})

onReachBottom(() => {
  handleReachBottom()
})
</script>
