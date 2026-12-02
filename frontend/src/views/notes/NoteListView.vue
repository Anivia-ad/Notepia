<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { listCourse } from '@/api/course'
import { listNote } from '@/api/note'
import { useMobileViewport } from '@/composables/useMobileViewport'
import type { Course } from '@/types/course'
import type { NoteListItem } from '@/types/note'

const route = useRoute()
const router = useRouter()
const { isMobile } = useMobileViewport()

const courses = ref<Course[]>([])
const notes = ref<NoteListItem[]>([])
const loading = ref(false)
const errorMessage = ref('')
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const courseId = ref<number | undefined>()

const activeCourseName = computed(() => {
  if (!courseId.value) {
    return ''
  }
  return (
    courses.value.find((course) => course.id === courseId.value)?.name ??
    notes.value[0]?.courseName ??
    ''
  )
})

const pageTitle = computed(() => {
  if (!courseId.value) {
    return '浏览 Markdown 笔记'
  }
  return activeCourseName.value ? `${activeCourseName.value} · Markdown 笔记` : '课程 Markdown 笔记'
})

function parsePositiveNumber(value: unknown, defaultValue: number) {
  const parsed = Number(Array.isArray(value) ? value[0] : value)

  if (!Number.isInteger(parsed) || parsed < 1) {
    return defaultValue
  }

  return parsed
}

function parseOptionalPositiveNumber(value: unknown) {
  if (value === undefined || value === null || value === '') {
    return undefined
  }

  const parsed = Number(Array.isArray(value) ? value[0] : value)

  if (!Number.isInteger(parsed) || parsed < 1) {
    return undefined
  }

  return parsed
}

function syncStateFromRoute() {
  page.value = parsePositiveNumber(route.query.page, 1)
  pageSize.value = parsePositiveNumber(route.query.pageSize, 10)
  courseId.value = parseOptionalPositiveNumber(route.query.courseId)
}

async function loadCoursesQuietly() {
  try {
    courses.value = await listCourse()
  } catch {
    // 课程名称可由笔记列表字段兜底，不阻断主列表渲染
  }
}

async function loadNotes() {
  syncStateFromRoute()

  loading.value = true
  errorMessage.value = ''

  try {
    const pageResult = await listNote({
      page: page.value,
      pageSize: pageSize.value,
      courseId: courseId.value,
    })

    notes.value = pageResult.rows
    total.value = pageResult.total
  } catch (error) {
    notes.value = []
    total.value = 0
    errorMessage.value = error instanceof Error ? error.message : '笔记列表加载失败'
  } finally {
    loading.value = false
  }
}

function clearCourseFilter() {
  void router.push({ path: '/notes', query: { page: '1', pageSize: String(pageSize.value) } })
}

function updateRouteQuery(nextPage: number, nextPageSize: number) {
  void router.push({
    path: '/notes',
    query: {
      ...(courseId.value ? { courseId: String(courseId.value) } : {}),
      page: String(nextPage),
      pageSize: String(nextPageSize),
    },
  })
}

function handlePageChange(nextPage: number) {
  updateRouteQuery(nextPage, pageSize.value)
}

function handlePageSizeChange(nextPageSize: number) {
  updateRouteQuery(1, nextPageSize)
}

function formatCreateTime(createTime: string) {
  return createTime.replace('T', ' ')
}

onMounted(() => {
  void loadCoursesQuietly()
  void loadNotes()
})

watch(
  () => route.fullPath,
  () => {
    void loadNotes()
  },
)
</script>

<template>
  <main class="note-page">
    <section class="note-header">
      <div class="header-main">
        <h1>{{ pageTitle }}</h1>
        <p class="summary">按发布时间浏览学习资料，点击任意笔记阅读完整 Markdown 正文。</p>
      </div>

      <el-button v-if="courseId" plain class="clear-course-btn" @click="clearCourseFilter">
        查看全部笔记
      </el-button>
    </section>

    <el-alert
      v-if="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="note-alert"
    >
      <template #title>
        <div class="alert-row">
          <span>{{ errorMessage }}</span>
          <el-button size="small" type="primary" plain @click="loadNotes">重新加载</el-button>
        </div>
      </template>
    </el-alert>

    <el-skeleton v-if="loading" :rows="6" animated />

    <el-empty v-else-if="!notes.length && !errorMessage" description="暂无笔记">
      <el-button v-if="courseId" type="primary" plain @click="clearCourseFilter">
        查看全部笔记
      </el-button>
    </el-empty>

    <section v-else class="note-list">
      <RouterLink
        v-for="note in notes"
        :key="note.id"
        class="note-card"
        :to="`/notes/${note.id}`"
      >
        <h2>{{ note.title }}</h2>

        <p class="note-meta tabular-nums">
          <span>{{ note.courseName }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ note.nickname?.trim() || note.username }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ formatCreateTime(note.createTime) }}</span>
          <span aria-hidden="true">·</span>
          <span>浏览 {{ note.viewCount }}</span>
        </p>
      </RouterLink>

      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="total"
        :page-sizes="[5, 10, 20, 50]"
        :pager-count="isMobile ? 5 : 7"
        :layout="isMobile ? 'prev, pager, next' : 'total, sizes, prev, pager, next'"
        class="note-pagination tabular-nums"
        @current-change="handlePageChange"
        @size-change="handlePageSizeChange"
      />
    </section>
  </main>
</template>

<style scoped>
.note-page {
  width: min(1120px, 100%);
  margin: 0 auto;
  padding: 32px 24px 64px;
}

.note-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
}

.header-main {
  min-width: 0;
}

.note-header h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.22;
}

.summary {
  margin: 8px 0 0;
  max-width: 65ch;
  color: var(--app-subtle);
  font-size: 15px;
  line-height: 1.65;
}

.clear-course-btn {
  flex-shrink: 0;
  border-radius: var(--radius-md);
}

.note-alert {
  margin-bottom: 20px;
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.note-list {
  display: grid;
  gap: 12px;
}

.note-card {
  display: block;
  width: 100%;
  min-width: 0;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  padding: 20px;
  background: var(--app-surface);
  color: inherit;
  transition:
    border-color 180ms var(--ease-out),
    background-color 180ms var(--ease-out);
}

.note-card:hover {
  border-color: var(--app-brand);
}

.note-card h2 {
  margin: 0 0 8px;
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.35;
  overflow-wrap: break-word;
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin: 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

.note-pagination {
  justify-content: flex-end;
  margin-top: 8px;
}

@media (max-width: 767px) {
  .note-page {
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .note-header h1 {
    font-size: 26px;
  }

  .clear-course-btn,
  .alert-row :deep(.el-button) {
    min-height: var(--touch-target-min);
  }

  .note-card {
    padding: 16px;
  }

  .note-pagination {
    justify-content: center;
  }
}
</style>
