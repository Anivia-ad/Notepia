<template>
  <main class="my-course-notes-page">
    <section class="page-header">
      <el-button text class="back-link" @click="goBack">返回个人中心</el-button>
      <h1>{{ pageTitle }}</h1>
      <p class="summary">
        {{ courseId ? '这里展示你在该课程下发布的全部笔记。' : '这里展示你发布的全部笔记。' }}
      </p>
    </section>

    <section class="toolbar">
      <el-input
        v-model="searchQuery"
        placeholder="按标题搜索"
        aria-label="按标题搜索我的笔记"
        :prefix-icon="Search"
        clearable
        class="search-box"
      />
      <div class="toolbar-actions">
        <el-button v-if="courseId" plain @click="viewPublicCourseNotes">
          查看该课程全部公开笔记
        </el-button>
        <el-button type="primary" @click="publishNote">
          {{ courseId ? '在该课程下发布笔记' : '发布笔记' }}
        </el-button>
      </div>
    </section>

    <el-alert
      v-if="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="page-alert"
    >
      <template #title>
        <div class="alert-row">
          <span>{{ errorMessage }}</span>
          <el-button size="small" type="primary" plain @click="loadNotes">重新加载</el-button>
        </div>
      </template>
    </el-alert>

    <div v-if="loading" class="loading-container">
      <el-skeleton :rows="6" animated />
    </div>

    <el-empty
      v-else-if="filteredNotes.length === 0"
      :description="emptyDescription"
      :image-size="112"
      class="empty-state"
    />

    <section v-else class="notes-grid">
      <article
        v-for="note in filteredNotes"
        :key="note.id"
        class="note-card"
        @click="viewNote(note.id)"
      >
        <RouterLink class="note-title-link" :to="`/notes/${note.id}`" @click.stop>
          <h2 class="note-title">{{ note.title }}</h2>
        </RouterLink>

        <div class="note-meta tabular-nums">
          <span>{{ note.courseName }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ formatDisplayDate(note.createTime) }}</span>
          <span aria-hidden="true">·</span>
          <span>浏览 {{ note.viewCount }}</span>
        </div>

        <div class="note-actions">
          <el-button size="small" @click.stop="editNote(note.id)">编辑</el-button>
          <el-button size="small" type="danger" plain @click.stop="deleteNote(note.id)">
            删除
          </el-button>
        </div>
      </article>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import { getUserNotes } from '@/api/user'
import { deleteNote as deleteNoteApi } from '@/api/note'
import type { NoteListItem } from '@/types/note'
import { formatDisplayDate } from '@/utils/format'

const route = useRoute()
const router = useRouter()

const notes = ref<NoteListItem[]>([])
const loading = ref(false)
const errorMessage = ref('')
const searchQuery = ref('')

const courseId = computed<number | undefined>(() => {
  const raw = Array.isArray(route.query.courseId) ? route.query.courseId[0] : route.query.courseId
  const parsed = Number(raw)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
})

const courseName = computed(() => {
  const raw = Array.isArray(route.query.courseName)
    ? route.query.courseName[0]
    : route.query.courseName
  return typeof raw === 'string' && raw.trim() ? raw.trim() : ''
})

const pageTitle = computed(() => {
  if (courseName.value) {
    return `${courseName.value} · 我的笔记`
  }
  if (courseId.value) {
    return '课程笔记 · 我的发布'
  }
  return '我的全部笔记'
})

const emptyDescription = computed(() => {
  if (notes.value.length > 0) {
    return '没有找到匹配的笔记'
  }
  return courseId.value ? '你在这门课程下还没有发布笔记' : '你还没有发布任何笔记'
})

const filteredNotes = computed(() => {
  const keyword = searchQuery.value.trim().toLowerCase()
  if (!keyword) {
    return notes.value
  }

  return notes.value.filter((note) => note.title.toLowerCase().includes(keyword))
})

async function loadNotes() {
  loading.value = true
  errorMessage.value = ''

  try {
    notes.value = await getUserNotes(courseId.value ? { courseId: courseId.value } : undefined)
  } catch (error) {
    notes.value = []
    errorMessage.value = error instanceof Error ? error.message : '加载课程笔记失败'
  } finally {
    loading.value = false
  }
}

function goBack() {
  void router.push('/user/personal-center')
}

function viewPublicCourseNotes() {
  if (!courseId.value) {
    return
  }

  void router.push({
    path: '/notes',
    query: {
      courseId: String(courseId.value),
      page: '1',
      pageSize: '10',
    },
  })
}

function publishNote() {
  if (!courseId.value) {
    void router.push('/note/publish')
    return
  }

  void router.push({
    path: '/note/publish',
    query: {
      courseId: String(courseId.value),
    },
  })
}

function viewNote(id: number) {
  void router.push(`/notes/${id}`)
}

function editNote(id: number) {
  void router.push(`/notes/${id}/edit`)
}

async function deleteNote(id: number) {
  try {
    await ElMessageBox.confirm('确定要删除这篇笔记吗？删除后无法恢复。', '确认删除', {
      confirmButtonText: '确定删除',
      cancelButtonText: '取消',
      type: 'warning',
    })

    await deleteNoteApi(id)
    ElMessage.success('笔记删除成功')
    await loadNotes()
  } catch (error) {
    if (error !== 'cancel') {
      const msg = error instanceof Error ? error.message : '删除失败，请重试'
      ElMessage.error(msg)
    }
  }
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

<style scoped>
.my-course-notes-page {
  width: min(1120px, 100%);
  margin: 0 auto;
  padding: 32px 24px 64px;
}

.page-header {
  margin-bottom: 24px;
}

.back-link {
  padding-left: 0;
  margin-bottom: 8px;
}

.page-header h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.22;
}

.summary {
  margin: 8px 0 0;
  color: var(--app-subtle);
  font-size: 15px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.search-box {
  width: min(360px, 100%);
}

.toolbar-actions {
  display: flex;
  gap: 10px;
}

.page-alert {
  margin-bottom: 20px;
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.loading-container,
.empty-state {
  margin-top: 8px;
}

.notes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.note-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 152px;
  padding: 18px;
  cursor: pointer;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  transition:
    transform 180ms var(--ease-out),
    border-color 180ms var(--ease-out);
}

.note-card:hover {
  border-color: var(--app-brand);
}

@media (prefers-reduced-motion: no-preference) {
  .note-card:hover {
    transform: translateY(-1px);
  }
}

.note-title-link {
  color: inherit;
}

.note-title {
  margin: 0;
  color: var(--app-heading);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.45;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.note-card:hover .note-title {
  color: var(--app-brand);
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin: 10px 0 14px;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

.note-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.note-actions :deep(.el-button) {
  border-radius: var(--radius-sm);
}

@media (max-width: 767px) {
  .my-course-notes-page {
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .page-header h1 {
    font-size: 26px;
  }

  .back-link,
  .alert-row :deep(.el-button) {
    min-height: var(--touch-target-min);
  }

  .toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .search-box {
    width: 100%;
  }

  .search-box :deep(.el-input__wrapper) {
    min-height: var(--touch-target-min);
  }

  .toolbar-actions {
    width: 100%;
    flex-direction: column;
  }

  .toolbar-actions :deep(.el-button) {
    min-height: var(--touch-target-min);
    margin-left: 0;
  }

  .notes-grid {
    grid-template-columns: 1fr;
  }

  .note-actions :deep(.el-button) {
    flex: 1;
    min-width: 64px;
    min-height: var(--touch-target-min);
    margin-left: 0;
  }
}
</style>
