<template>
  <view class="min-h-screen bg-canvas px-4 pb-[env(safe-area-inset-bottom)] pt-4 text-ink">
    <view class="flex flex-col gap-4 pb-6">
      <view class="flex flex-col gap-1.5">
        <AppTag variant="sand" size="sm" custom-class="self-start">Notepia · 课程广场</AppTag>
        <text class="text-xl font-medium text-ink">探索校园课程笔记</text>
        <text class="text-sm leading-relaxed text-muted">
          选择任意课程，匿名浏览同学分享的 Markdown 学习资料。
        </text>
        <text v-if="initialized && courses.length > 0" class="text-xs text-subtle">
          共 {{ courses.length }} 门课程
        </text>
      </view>

      <view v-if="loading && courses.length === 0" class="flex flex-col gap-3">
        <view
          v-for="item in SKELETON_COUNT"
          :key="item"
          class="flex min-h-[144rpx] flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-4"
        >
          <view class="h-5 w-3/4 rounded-md bg-surface-sand" />
          <view class="flex flex-row items-center justify-between gap-2">
            <view class="h-6 w-24 rounded-full bg-surface-sand" />
            <view class="h-4 w-16 rounded-md bg-surface-sand" />
          </view>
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

      <view v-else class="flex flex-col gap-3">
        <CourseCard
          v-for="course in courses"
          :key="course.id"
          :course="course"
          @select="handleSelectCourse"
        />
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onLoad, onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppTag from '@/components/AppTag.vue'
import CourseCard from '@/components/CourseCard.vue'
import { useCoursesPage } from '@/composables/useCoursesPage'

const SKELETON_COUNT = 4

const {
  courses,
  loading,
  errorMessage,
  initialized,
  loadCourses,
  handleShow,
  handlePullDownRefresh,
  handleSelectCourse,
} = useCoursesPage()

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
