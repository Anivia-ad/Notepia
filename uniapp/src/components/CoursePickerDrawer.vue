<template>
  <view v-if="visible" class="fixed inset-0 z-50 flex flex-col justify-end">
    <view class="absolute inset-0 bg-scrim" @tap="emit('close')" @touchmove.stop.prevent="noop" />

    <view
      class="relative z-10 flex h-[76vh] flex-col overflow-hidden rounded-t-[44rpx] border-t border-line-warm bg-canvas pb-[env(safe-area-inset-bottom)]"
    >
      <view class="flex shrink-0 items-center justify-center pb-1 pt-2.5">
        <view class="h-1 w-9 rounded-full bg-warm" />
      </view>

      <view class="flex shrink-0 flex-row items-center justify-between px-4 pb-2.5 pt-1">
        <text class="text-base font-medium text-ink">选择课程</text>
        <view
          class="inline-flex min-h-[88rpx] min-w-[88rpx] items-center justify-center rounded-full text-lg text-muted active:opacity-80"
          @tap="emit('close')"
        >
          <text>×</text>
        </view>
      </view>

      <view class="flex shrink-0 flex-col gap-2 border-b border-line px-3.5 pb-2.5">
        <view
          class="flex min-h-[80rpx] flex-row items-center gap-2 rounded-xl border border-line-warm bg-surface px-3"
        >
          <image src="/static/icons/search.png" mode="aspectFit" class="h-4 w-4 shrink-0" />
          <input
            v-model="drawerKeyword"
            type="text"
            confirm-type="search"
            :maxlength="60"
            :placeholder="`筛选 ${courses.length} 门课程或院系...`"
            placeholder-class="text-subtle"
            class="h-[80rpx] min-h-[80rpx] flex-1 text-sm text-ink"
          />
          <view
            v-if="drawerKeyword.length > 0"
            class="inline-flex h-[64rpx] w-[64rpx] shrink-0 items-center justify-center rounded-full bg-surface-sand text-sm text-ink-charcoal active:opacity-80"
            @tap="handleClearDrawerSearch"
          >
            <text>×</text>
          </view>
        </view>

        <CourseDeptFilterBar
          v-if="courses.length > 0"
          :options="departmentOptions"
          :selected-department="isSearching ? null : drawerDepartment"
          :total-count="courses.length"
          id-prefix="drawer-dept-"
          @select="handleSelectDepartment"
        />
      </view>

      <scroll-view scroll-y class="h-0 min-h-0 flex-1">
        <view class="flex flex-col gap-2 px-3.5 py-3">
          <view
            v-if="loading && courses.length === 0"
            class="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-line-warm bg-surface px-4 py-8 text-center"
          >
            <text class="text-sm font-medium text-ink">正在加载课程...</text>
            <text class="text-xs text-muted">请稍候</text>
          </view>

          <view
            v-else-if="!loading && courses.length === 0"
            class="flex flex-col items-center justify-center gap-2 rounded-xl border border-line-warm bg-surface px-4 py-8 text-center"
          >
            <text class="text-sm font-medium text-ink">课程加载失败</text>
            <text class="text-xs text-muted">暂时未能获取课程清单，请点击重试。</text>
            <view
              class="mt-1 inline-flex min-h-[88rpx] items-center justify-center rounded-xl border border-warm bg-surface-sand px-4 text-xs font-medium text-ink-charcoal active:opacity-80"
              @tap="emit('retry')"
            >
              <text>重新加载</text>
            </view>
          </view>

          <template v-else>
            <view
              v-if="!isSearching"
              :class="drawerRowClass(selectedCourseId === null)"
              @tap="emit('select', null, null)"
            >
              <view class="flex min-w-0 flex-1 flex-col gap-0.5">
                <text :class="drawerTitleClass(selectedCourseId === null)">全部课程</text>
                <text class="truncate text-xs text-muted">不限定课程，浏览全站学习资料</text>
              </view>
              <view class="flex shrink-0 flex-row items-center gap-2">
                <view
                  class="inline-flex items-center rounded-full bg-brand-tint px-2.5 py-0.5 text-xs font-medium text-brand"
                >
                  <text>{{ totalNoteCount }} 篇</text>
                </view>
                <text v-if="selectedCourseId === null" class="text-sm font-medium text-brand">
                  ✓
                </text>
              </view>
            </view>

            <view
              v-for="course in filteredCourses"
              :key="course.id"
              :class="drawerRowClass(selectedCourseId === course.id)"
              @tap="emit('select', course.id, course.name)"
            >
              <view class="flex min-w-0 flex-1 flex-col gap-0.5">
                <view :class="drawerTitleClass(selectedCourseId === course.id)">
                  <text
                    v-for="(seg, idx) in splitHighlightSegments(course.name, trimmedKeyword)"
                    :key="idx"
                    :class="seg.matched ? 'font-medium text-brand' : ''"
                  >
                    {{ seg.text }}
                  </text>
                </view>
                <view class="truncate text-xs text-muted">
                  <text
                    v-for="(seg, idx) in splitHighlightSegments(
                      formatDepartmentLabel(course.department),
                      trimmedKeyword,
                    )"
                    :key="idx"
                    :class="seg.matched ? 'font-medium text-brand' : ''"
                  >
                    {{ seg.text }}
                  </text>
                </view>
              </view>

              <view class="flex shrink-0 flex-row items-center gap-2">
                <view :class="countBadgeClass(getCourseNoteCount(course))">
                  <text>{{ getCourseNoteCount(course) }} 篇</text>
                </view>
                <text v-if="selectedCourseId === course.id" class="text-sm font-medium text-brand">
                  ✓
                </text>
              </view>
            </view>

            <view
              v-if="filteredCourses.length === 0"
              class="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-line-warm bg-surface px-4 py-6 text-center"
            >
              <text class="text-sm font-medium text-ink">未匹配到课程</text>
              <text class="text-xs text-muted">尝试换个关键词或清空筛选</text>
            </view>
          </template>
        </view>
      </scroll-view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import CourseDeptFilterBar from '@/components/CourseDeptFilterBar.vue'
import type { Course } from '@/types/course'
import {
  buildDepartmentOptions,
  filterCourses,
  formatDepartmentLabel,
  getCourseNoteCount,
  splitHighlightSegments,
} from '@/utils/courseDiscovery'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  visible: boolean
  courses: Course[]
  selectedCourseId: number | null
  totalNoteCount: number
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
})

const emit = defineEmits<{
  close: []
  retry: []
  select: [courseId: number | null, courseName: string | null]
}>()

const drawerKeyword = ref('')
const drawerDepartment = ref<string | null>(null)

const trimmedKeyword = computed(() => drawerKeyword.value.trim())
const isSearching = computed(() => trimmedKeyword.value.length > 0)
const departmentOptions = computed(() => buildDepartmentOptions(props.courses))
const filteredCourses = computed(() =>
  filterCourses(props.courses, {
    keyword: drawerKeyword.value,
    department: drawerDepartment.value,
  }),
)

watch(
  () => props.visible,
  (open) => {
    if (open) {
      drawerKeyword.value = ''
      drawerDepartment.value = null
    }
  },
)

function handleSelectDepartment(department: string | null): void {
  drawerKeyword.value = ''
  drawerDepartment.value = department
}

function handleClearDrawerSearch(): void {
  drawerKeyword.value = ''
}

function drawerRowClass(active: boolean): string {
  const base =
    'flex min-h-[104rpx] flex-row items-center justify-between gap-3 rounded-xl border px-3 py-2.5 active:opacity-80'
  return active ? `${base} border-brand bg-brand-tint` : `${base} border-line bg-surface`
}

function drawerTitleClass(active: boolean): string {
  const base = 'truncate text-sm font-medium'
  return active ? `${base} text-brand` : `${base} text-ink`
}

function countBadgeClass(count: number): string {
  const base = 'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs'
  return count > 0
    ? `${base} bg-brand-tint font-medium text-brand`
    : `${base} border border-line-warm text-subtle`
}

function noop(): void {}
</script>
