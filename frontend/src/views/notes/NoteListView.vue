<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { listNote } from '@/api/note'
import type { NoteListItem } from '@/types/note'

const route = useRoute()
const router = useRouter()

const notes = ref<NoteListItem[]>([])
const loading = ref(false)
const errorMessage = ref('')
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const courseId = ref<number | undefined>()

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
      <p class="eyebrow">{{ courseId ? '课程笔记' : '笔记广场' }}</p>
      <h1>{{ courseId ? '查看该课程下的 Markdown 笔记' : '浏览同学分享的 Markdown 笔记' }}</h1>
      <p class="summary">按发布时间浏览学习资料，进入详情阅读完整 Markdown 正文。</p>
    </section>

    <el-alert
      v-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="note-alert"
    />

    <el-skeleton v-if="loading" :rows="6" animated />

    <el-empty v-else-if="!notes.length && !errorMessage" description="暂无笔记" />

    <section v-else class="note-list">
      <article v-for="note in notes" :key="note.id" class="note-card">
        <div class="note-main">
          <h2>{{ note.title }}</h2>

          <div class="note-meta">
            <span>{{ note.courseName }}</span>
            <span>{{ note.nickname?.trim() || note.username }}</span>
            <span>{{ formatCreateTime(note.createTime) }}</span>
            <span>浏览 {{ note.viewCount }}</span>
          </div>
        </div>

        <el-button type="primary" plain @click="router.push(`/notes/${note.id}`)"
          >查看详情</el-button
        >
      </article>

      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="total"
        :page-sizes="[5, 10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        class="note-pagination"
        @current-change="handlePageChange"
        @size-change="handlePageSizeChange"
      />
    </section>
  </main>
</template>

<style scoped>
.note-page {
  width: min(1080px, 100%);
  margin: 0 auto;
  padding: 32px 20px;
}

.note-header {
  margin-bottom: 24px;
}

.eyebrow {
  margin: 0 0 8px;
  color: var(--app-accent);
  font-weight: 700;
}

.note-header h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 32px;
  line-height: 1.25;
}

.summary {
  margin: 12px 0 0;
  color: var(--app-subtle);
}

.note-alert {
  margin-bottom: 20px;
}

.note-list {
  display: grid;
  gap: 16px;
}

.note-card {
  display: flex;
  min-height: 116px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 18px;
  background: var(--app-surface);
}

.note-main {
  min-width: 0;
}

.note-card h2 {
  margin: 0 0 12px;
  color: var(--app-heading);
  font-size: 18px;
  line-height: 1.35;
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  color: var(--app-muted);
  font-size: 14px;
}

.note-pagination {
  justify-content: flex-end;
  margin-top: 8px;
}

@media (max-width: 640px) {
  .note-card {
    align-items: stretch;
    flex-direction: column;
  }

  .note-pagination {
    justify-content: flex-start;
  }
}
</style>
