<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { adminAddCourse, adminListCourse, adminListCourseDepartments } from '@/api/admin'
import type { Course } from '@/types/course'

const loading = ref(false)
const adding = ref(false)
const loadingDepartments = ref(false)
const courses = ref<Course[]>([])
const departments = ref<string[]>([])
const total = ref(0)

const query = reactive({
  page: 1,
  pageSize: 10,
  name: '',
})

const addForm = reactive({
  name: '',
  department: '',
})

const showAddDialog = ref(false)

const courseNameKeyword = computed(() => query.name.trim())

async function loadCourses() {
  loading.value = true
  try {
    const data = await adminListCourse({
      page: query.page,
      pageSize: query.pageSize,
      name: query.name.trim() || undefined,
    })
    courses.value = data.rows
    total.value = data.total
  } catch {
    courses.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

async function loadDepartments() {
  loadingDepartments.value = true
  try {
    departments.value = await adminListCourseDepartments()
  } catch {
    departments.value = []
  } finally {
    loadingDepartments.value = false
  }
}

function handleSearch() {
  query.page = 1
  void loadCourses()
}

function handleReset() {
  query.page = 1
  query.pageSize = 10
  query.name = ''
  void loadCourses()
}

function openAddDialog() {
  addForm.name = ''
  addForm.department = ''
  showAddDialog.value = true
  void loadDepartments()
}

async function handleAddCourse() {
  if (!addForm.name.trim()) {
    ElMessage.warning('请输入课程名称')
    return
  }
  if (!addForm.department.trim()) {
    ElMessage.warning('请选择院系')
    return
  }

  adding.value = true
  try {
    await adminAddCourse({
      name: addForm.name.trim(),
      department: addForm.department.trim(),
    })
    ElMessage.success('课程添加成功')
    showAddDialog.value = false
    await loadCourses()
  } catch (error) {
    ElMessage.error('课程添加失败，请稍后重试')
  } finally {
    adding.value = false
  }
}

function handlePageChange(page: number) {
  query.page = page
  void loadCourses()
}

function handlePageSizeChange(pageSize: number) {
  query.page = 1
  query.pageSize = pageSize
  void loadCourses()
}

function formatCreateTime(createTime: string) {
  return createTime.replace('T', ' ')
}

onMounted(() => {
  void loadCourses()
})
</script>

<template>
  <section class="admin-page">
    <el-card shadow="never" class="filter-card">
      <div class="filter-row">
        <div class="filter-item">
          <label class="filter-label">课程名称</label>
          <el-input
            v-model="query.name"
            clearable
            placeholder="输入课程名称关键词"
            class="filter-control"
            @keyup.enter="handleSearch"
          />
        </div>

        <div class="filter-actions">
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
          <el-button type="success" @click="openAddDialog">新增课程</el-button>
        </div>
      </div>

      <div class="filter-meta">
        <span>课程名称：{{ courseNameKeyword || '不限' }}</span>
      </div>
    </el-card>

    <el-card shadow="never" class="table-card">
      <el-table v-loading="loading" :data="courses" empty-text="暂无课程数据" class="courses-table">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="name" label="课程名称" min-width="200" />
        <el-table-column prop="department" label="院系" min-width="180" />
        <el-table-column label="创建时间" min-width="180">
          <template #default="{ row }">
            {{ formatCreateTime(row.createTime) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" min-width="180">
          <template #default="{ row }">
            {{ formatCreateTime(row.updateTime) }}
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

    <!-- 新增课程对话框 -->
    <el-dialog v-model="showAddDialog" title="新增课程" width="500px">
      <el-form :model="addForm" label-width="80px">
        <el-form-item label="课程名称" required>
          <el-input v-model="addForm.name" placeholder="请输入课程名称" />
        </el-form-item>
        <el-form-item label="院系" required>
          <el-select
            v-model="addForm.department"
            class="dialog-control"
            filterable
            clearable
            :loading="loadingDepartments"
            placeholder="请选择院系"
            empty-text="暂无院系数据"
          >
            <el-option
              v-for="department in departments"
              :key="department"
              :label="department"
              :value="department"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showAddDialog = false">取消</el-button>
        <el-button type="primary" :loading="adding" @click="handleAddCourse">
          确定
        </el-button>
      </template>
    </el-dialog>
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

.filter-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-top: 10px;
  color: #909399;
  font-size: 13px;
}

.courses-table :deep(th.el-table__cell) {
  background: transparent;
  color: #909399;
  font-size: 13px;
  font-weight: 500;
}

.courses-table :deep(td.el-table__cell) {
  padding-top: 10px;
  padding-bottom: 10px;
}

.table-footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.dialog-control {
  width: 100%;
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
