<template>
  <main class="my-course-notes-page">
    <section class="page-header">
      <el-button text class="back-link" @click="goBack">返回个人中心</el-button>
      <p class="eyebrow">我的课程笔记</p>
      <h1>{{ pageTitle }}</h1>
      <p class="summary">
        {{ courseId ? '这里展示你在该课程下发布的全部笔记。' : '这里展示你发布的全部笔记。' }}
      </p>
    </section>

    <section class="toolbar">
      <el-input
        v-model="searchQuery"
        placeholder="按标题搜索"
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
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="page-alert"
    />

    <div v-if="loading" class="loading-container">
      <el-skeleton :rows="6" animated />
    </div>

    <el-empty
      v-else-if="filteredNotes.length === 0"
      :description="emptyDescription"
      :image-size="120"
      class="empty-state"
    />

    <section v-else class="notes-grid">
      <el-card
        v-for="note in filteredNotes"
        :key="note.id"
        class="note-card"
        shadow="never"
        @click="viewNote(note.id)"
      >
        <template #header>
          <div class="card-header">
            <h2 class="note-title">{{ note.title }}</h2>
            <span class="note-index">#{{ note.id }}</span>
          </div>
        </template>

        <div class="note-meta">
          <span>{{ note.courseName }}</span>
          <span>{{ formatDisplayDate(note.createTime) }}</span>
          <span>浏览 {{ note.viewCount }}</span>
        </div>

        <div class="note-actions">
          <el-button size="small" @click.stop="editNote(note.id)">编辑</el-button>
          <el-button size="small" type="danger" plain @click.stop="deleteNote(note.id)">
            删除
          </el-button>
        </div>
      </el-card>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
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
    return `课程 #${courseId.value} · 我的笔记`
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
  width: min(1080px, 100%);
  margin: 0 auto;
  padding: 32px 20px 48px;
}

.page-header {
  margin-bottom: 24px;
}

.back-link {
  padding-left: 0;
  margin-bottom: 8px;
}

.eyebrow {
  margin: 0 0 8px;
  color: #2f6f73;
  font-weight: 700;
}

.page-header h1 {
  margin: 0;
  color: #172026;
  font-size: 32px;
  line-height: 1.25;
}

.summary {
  margin: 12px 0 0;
  color: #5f6b76;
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
  min-height: 170px;
  cursor: pointer;
  border: 1px solid #d9e1e8;
  border-radius: 8px;
  transition:
    transform 0.18s ease,
    border-color 0.18s ease,
    box-shadow 0.18s ease;
}

.note-card:hover {
  transform: translateY(-3px);
  border-color: rgba(22, 125, 104, 0.32);
  box-shadow: 0 18px 36px rgba(24, 33, 31, 0.1);
}

.note-card :deep(.el-card__header) {
  padding: 16px 16px 10px;
  border-bottom: 0;
}

.note-card :deep(.el-card__body) {
  padding: 0 16px 16px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.note-title {
  margin: 0;
  color: #172026;
  font-size: 17px;
  font-weight: 800;
  line-height: 1.45;
  flex: 1;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.note-index {
  flex: 0 0 auto;
  padding: 3px 7px;
  color: #b78a2e;
  font-size: 12px;
  font-weight: 800;
  background: rgba(183, 138, 46, 0.1);
  border: 1px solid rgba(183, 138, 46, 0.2);
  border-radius: 8px;
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin: 12px 0 14px;
  color: #66717d;
  font-size: 13px;
}

.note-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.note-actions :deep(.el-button) {
  border-radius: 8px;
}

@media (max-width: 768px) {
  .my-course-notes-page {
    padding: 20px 14px 36px;
  }

  .toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .search-box {
    width: 100%;
  }

  .toolbar-actions {
    width: 100%;
    flex-direction: column;
  }

  .notes-grid {
    grid-template-columns: 1fr;
  }
}
</style>
