<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { adminDeleteNote, adminListNote } from '@/api/admin'
import { listCourse } from '@/api/course'
import type { Course } from '@/types/course'
import type { NoteListItem } from '@/types/note'

const loading = ref(false)
const deletingId = ref<number | null>(null)
const notes = ref<NoteListItem[]>([])
const total = ref(0)
const courses = ref<Course[]>([])

const query = reactive({
  page: 1,
  pageSize: 10,
  courseId: undefined as number | undefined,
  username: '',
})

const selectedCourseName = computed(() => {
  if (!query.courseId) {
    return '全部课程'
  }

  return courses.value.find((course) => course.id === query.courseId)?.name ?? '已选课程'
})

const authorKeyword = computed(() => query.username.trim())

async function loadCourses() {
  courses.value = await listCourse()
}

async function loadNotes() {
  loading.value = true
  try {
    const data = await adminListNote({
      page: query.page,
      pageSize: query.pageSize,
      courseId: query.courseId,
      username: query.username.trim() || undefined,
    })
    notes.value = data.rows
    total.value = data.total
  } catch {
    notes.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.page = 1
  void loadNotes()
}

function handleReset() {
  query.page = 1
  query.pageSize = 10
  query.courseId = undefined
  query.username = ''
  void loadNotes()
}

async function handleDelete(row: NoteListItem) {
  await ElMessageBox.confirm(`确认删除笔记《${row.title}》吗？该操作不可恢复。`, '删除笔记', {
    type: 'warning',
    confirmButtonText: '确认删除',
    cancelButtonText: '取消',
  })

  deletingId.value = row.id
  try {
    await adminDeleteNote(row.id)
    ElMessage.success('笔记已删除')
    await loadNotes()
  } finally {
    deletingId.value = null
  }
}

function handlePageChange(page: number) {
  query.page = page
  void loadNotes()
}

function handlePageSizeChange(pageSize: number) {
  query.page = 1
  query.pageSize = pageSize
  void loadNotes()
}

function formatCreateTime(createTime: string) {
  return createTime.replace('T', ' ')
}

onMounted(async () => {
  await loadCourses()
  await loadNotes()
})
</script>

<template>
  <section class="admin-page">
    <el-card shadow="never" class="filter-card">
      <div class="filter-row">
        <div class="filter-item">
          <label class="filter-label">课程</label>
          <el-select v-model="query.courseId" clearable placeholder="全部课程" class="filter-control">
            <el-option
              v-for="course in courses"
              :key="course.id"
              :label="course.name"
              :value="course.id"
            />
          </el-select>
        </div>

        <div class="filter-item">
          <label class="filter-label">作者</label>
          <el-input
            v-model="query.username"
            clearable
            placeholder="输入作者用户名"
            class="filter-control"
            @keyup.enter="handleSearch"
          />
        </div>

        <div class="filter-actions">
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </div>
      </div>

      <div class="filter-meta">
        <span>课程：{{ selectedCourseName }}</span>
        <span>作者：{{ authorKeyword || '不限' }}</span>
      </div>
    </el-card>

    <el-card shadow="never" class="table-card">
      <el-table v-loading="loading" :data="notes" empty-text="暂无笔记数据" class="notes-table">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="title" label="标题" min-width="260" show-overflow-tooltip />
        <el-table-column prop="courseName" label="课程" min-width="180" />
        <el-table-column prop="username" label="作者" width="140" />
        <el-table-column prop="viewCount" label="浏览量" width="100" />
        <el-table-column label="发布时间" min-width="180">
          <template #default="{ row }">
            {{ formatCreateTime(row.createTime) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button
              type="danger"
              link
              :loading="deletingId === row.id"
              @click="handleDelete(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="table-footer">
        <el-pagination
          background
          layout="total, sizes, prev, pager, next"
          :total="total"
          :current-page="query.page"
          :page-size="query.pageSize"
          :page-sizes="[10, 20, 50]"
          @current-change="handlePageChange"
          @size-change="handlePageSizeChange"
        />
      </div>
    </el-card>
  </section>
</template>

<style scoped>
.admin-page {
  display: grid;
  gap: 12px;
}

.filter-card,
.table-card {
  border-radius: 8px;
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: end;
}

.filter-item {
  display: grid;
  gap: 6px;
}

.filter-label {
  color: #606266;
  font-size: 14px;
  line-height: 20px;
}

.filter-control {
  width: 220px;
}

.filter-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}

.filter-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-top: 10px;
  color: #909399;
  font-size: 13px;
}

.notes-table :deep(th.el-table__cell) {
  background: transparent;
  color: #909399;
  font-size: 13px;
  font-weight: 500;
}

.notes-table :deep(td.el-table__cell) {
  padding-top: 10px;
  padding-bottom: 10px;
}

.notes-table :deep(.el-button--danger.is-link) {
  padding: 0;
}

.table-footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

@media (max-width: 900px) {
  .filter-row {
    align-items: stretch;
  }

  .filter-item,
  .filter-control {
    width: 100%;
  }

  .filter-actions {
    justify-content: flex-start;
  }

  .table-footer {
    justify-content: flex-start;
  }
}
</style>
