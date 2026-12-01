<template>
  <view class="min-h-screen bg-canvas pb-[env(safe-area-inset-bottom)] text-ink">
    <view
      class="sticky top-0 z-10 flex flex-col gap-2.5 border-b border-line bg-canvas px-3.5 pb-2.5 pt-1.5"
    >
      <view
        class="flex min-h-[88rpx] flex-row items-center gap-2 rounded-xl border border-line-warm bg-surface px-3"
      >
        <image src="/static/icons/search.png" mode="aspectFit" class="h-4 w-4 shrink-0" />
        <input
          v-model="keyword"
          type="text"
          confirm-type="search"
          :maxlength="60"
          :placeholder="searchPlaceholder"
          placeholder-class="text-subtle"
          class="h-[88rpx] min-h-[88rpx] flex-1 text-sm text-ink"
        />
        <view
          v-if="keyword.length > 0"
          class="inline-flex h-[64rpx] w-[64rpx] shrink-0 items-center justify-center rounded-full bg-surface-sand text-sm text-ink-charcoal active:opacity-80"
          @tap="handleClearSearch"
        >
          <text>×</text>
        </view>
      </view>

      <CourseDeptFilterBar
        v-if="courses.length > 0"
        :options="departmentOptions"
        :selected-department="isSearching ? null : selectedDepartment"
        :total-count="totalCourseCount"
        id-prefix="courses-dept-"
        @select="handleSelectDepartment"
      />
    </view>

    <view class="flex flex-col gap-2.5 px-3.5 pb-6 pt-2.5">
      <view
        v-if="(loading || !initialized) && courses.length === 0 && !errorMessage"
        class="flex flex-col gap-2.5"
      >
        <view
          v-for="item in SKELETON_COUNT"
          :key="item"
          class="flex min-h-[116rpx] flex-row items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-3"
        >
          <view class="flex flex-1 flex-col gap-2">
            <view class="h-4 w-3/5 rounded-md bg-surface-sand" />
            <view class="h-3 w-2/5 rounded-md bg-surface-sand" />
          </view>
          <view class="h-6 w-14 rounded-full bg-surface-sand" />
        </view>
      </view>

      <AppEmptyState
        v-else-if="errorMessage && courses.length === 0"
        title="课程加载失败"
        :description="errorMessage"
        action-text="重新加载"
        @action="loadCourses()"
      />

      <AppEmptyState
        v-else-if="initialized && !loading && courses.length === 0"
        title="暂无课程"
        description="当前还没有公开课程，请下拉刷新或稍后再试。"
        action-text="重新加载"
        @action="loadCourses()"
      />

      <template v-else>
        <view class="flex flex-row items-center justify-between gap-2 px-0.5">
          <text class="min-w-0 flex-1 truncate text-xs text-muted">{{ contextSummary }}</text>
          <view
            v-if="isSearching"
            class="inline-flex min-h-[64rpx] shrink-0 items-center px-1 text-xs font-medium text-brand active:opacity-80"
            @tap="handleClearSearch"
          >
            <text>清空</text>
          </view>
          <view
            v-else-if="selectedDepartment"
            class="inline-flex min-h-[64rpx] shrink-0 items-center px-1 text-xs font-medium text-brand active:opacity-80"
            @tap="handleSelectDepartment(null)"
          >
            <text>看全部</text>
          </view>
        </view>

        <AppEmptyState
          v-if="filteredCourses.length === 0"
          title="未找到匹配的课程"
          :description="`尝试缩短课程关键词，或查看全部 ${totalCourseCount} 门课程。`"
          action-text="查看全部课程"
          action-variant="primary"
          @action="handleResetFilters"
        />

        <view v-else class="flex flex-col gap-2.5">
          <CourseCard
            v-for="course in filteredCourses"
            :key="course.id"
            :course="course"
            :highlight-query="trimmedKeyword"
            @select="handleSelectCourse"
          />
        </view>
      </template>

      <view
        class="mt-2 flex min-h-[72rpx] flex-row items-center justify-center gap-1.5 border-t border-line pt-3 text-xs text-subtle active:opacity-80"
        @tap="handleOpenAbout"
      >
        <text>Notepia · 码头牛批小组</text>
        <text class="font-medium text-brand">关于</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { onLoad, onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import AppEmptyState from '@/components/AppEmptyState.vue'
import CourseCard from '@/components/CourseCard.vue'
import CourseDeptFilterBar from '@/components/CourseDeptFilterBar.vue'
import { useCoursesPage } from '@/composables/useCoursesPage'
import { navigateToAbout } from '@/utils/navigation'

const SKELETON_COUNT = 6

const {
  courses,
  keyword,
  selectedDepartment,
  totalCourseCount,
  isSearching,
  departmentOptions,
  filteredCourses,
  loading,
  errorMessage,
  initialized,
  loadCourses,
  handleSelectDepartment,
  handleClearSearch,
  handleResetFilters,
  handleShow,
  handlePullDownRefresh,
  handleSelectCourse,
} = useCoursesPage()

const trimmedKeyword = computed(() => keyword.value.trim())

const searchPlaceholder = computed(() =>
  totalCourseCount.value > 0
    ? `搜索 ${totalCourseCount.value} 门课程或院系...`
    : '搜索课程名称或院系...',
)

const contextSummary = computed(() => {
  if (isSearching.value) {
    return `在全部院系中匹配“${trimmedKeyword.value}” · 共 ${filteredCourses.value.length} 门`
  }
  if (selectedDepartment.value) {
    return `${selectedDepartment.value} · 共 ${filteredCourses.value.length} 门课程`
  }
  return `全部院系 · 共 ${totalCourseCount.value} 门课程，点选进入对应笔记`
})

function handleOpenAbout(): void {
  navigateToAbout()
}

onLoad(() => {
  void loadCourses()
})

onShow(() => {
  handleShow()
})

onPullDownRefresh(() => {
  return handlePullDownRefresh()
})
</script>
