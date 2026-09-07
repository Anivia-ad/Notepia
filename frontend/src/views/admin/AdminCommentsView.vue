<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { adminDeleteComment, adminListComment, adminListCommentNoteTitles } from '@/api/admin'
import type { AdminCommentItem } from '@/types/admin'

const loading = ref(false)
const deletingId = ref<number | null>(null)
const comments = ref<AdminCommentItem[]>([])
const noteTitleOptions = ref<string[]>([])
const total = ref(0)
const errorMessage = ref('')

const query = reactive({
  page: 1,
  pageSize: 10,
  noteTitle: '',
})

async function loadComments() {
  loading.value = true
  try {
    const data = await adminListComment({
      page: query.page,
      pageSize: query.pageSize,
      noteTitle: query.noteTitle.trim() || undefined,
    })
    comments.value = data.rows
    total.value = data.total
    errorMessage.value = ''
  } catch {
    comments.value = []
    total.value = 0
    errorMessage.value = '评论列表加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

async function loadNoteTitleOptions() {
  try {
    noteTitleOptions.value = await adminListCommentNoteTitles()
  } catch {
    noteTitleOptions.value = []
  }
}

function handleSearch() {
  query.page = 1
  void loadComments()
}

function handleReset() {
  query.page = 1
  query.pageSize = 10
  query.noteTitle = ''
  void loadComments()
}

async function handleDelete(row: AdminCommentItem) {
  try {
    await ElMessageBox.confirm(
      `确认删除用户「${row.username}」的这条评论吗？该操作不可恢复。`,
      '删除评论',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
      },
    )
  } catch {
    return
  }

  deletingId.value = row.id
  try {
    await adminDeleteComment(row.id)
    ElMessage.success('评论已删除')
    await Promise.all([loadComments(), loadNoteTitleOptions()])
  } catch {
    ElMessage.error('评论删除失败，请稍后重试')
  } finally {
    deletingId.value = null
  }
}

function handlePageChange(page: number) {
  query.page = page
  void loadComments()
}

function handlePageSizeChange(pageSize: number) {
  query.page = 1
  query.pageSize = pageSize
  void loadComments()
}

function formatCreateTime(createTime: string) {
  return createTime.replace('T', ' ')
}

onMounted(() => {
  void Promise.all([loadComments(), loadNoteTitleOptions()])
})
</script>

<template>
  <section class="admin-page">
    <el-card shadow="never" class="filter-card">
      <div class="filter-row">
        <div class="filter-item">
          <label class="filter-label">笔记标题</label>
          <el-select
            v-model="query.noteTitle"
            allow-create
            clearable
            default-first-option
            filterable
            placeholder="输入笔记标题关键词"
            class="filter-control"
            @keyup.enter="handleSearch"
          >
            <el-option
              v-for="title in noteTitleOptions"
              :key="title"
              :label="title"
              :value="title"
            />
          </el-select>
        </div>

        <div class="filter-actions">
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="table-card">
      <el-alert
        v-if="errorMessage"
        :title="errorMessage"
        type="error"
        show-icon
        class="table-alert"
      >
        <template #default>
          <el-button link type="primary" @click="loadComments">重新加载</el-button>
        </template>
      </el-alert>

      <el-table
        v-loading="loading"
        :data="comments"
        :empty-text="errorMessage ? '评论列表加载失败' : '暂无评论数据'"
        class="comments-table"
      >
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="noteId" label="笔记ID" width="100" />
        <el-table-column prop="noteTitle" label="笔记标题" min-width="220" show-overflow-tooltip />
        <el-table-column prop="username" label="评论作者" width="140" />
        <el-table-column prop="content" label="评论内容" min-width="320" show-overflow-tooltip />
        <el-table-column label="评论时间" min-width="180">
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
  width: 260px;
}

.filter-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}

.comments-table :deep(th.el-table__cell) {
  background: transparent;
  color: #909399;
  font-size: 13px;
  font-weight: 500;
}

.comments-table :deep(td.el-table__cell) {
  padding-top: 10px;
  padding-bottom: 10px;
}

.comments-table :deep(.el-button--danger.is-link) {
  padding: 0;
}

.table-alert {
  margin-bottom: 12px;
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
