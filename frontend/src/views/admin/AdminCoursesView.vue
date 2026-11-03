<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { TableInstance } from 'element-plus'
import {
  adminAddCourse,
  adminDeleteCourse,
  adminListCourse,
  adminListCourseDepartments,
  adminUpdateCourse,
} from '@/api/admin'
import type { Course } from '@/types/course'

const loading = ref(false)
const adding = ref(false)
const loadingDepartments = ref(false)
const coursesTableRef = ref<TableInstance | null>(null)
const courses = ref<Course[]>([])
const departments = ref<string[]>([])
const total = ref(0)

// 批量删除相关状态
const multipleSelection = ref<Course[]>([])
const isBatchMode = ref(false)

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

// 修改课程相关状态
const showEditDialog = ref(false)
const editingCourseId = ref<number | null>(null)
const editForm = reactive({
  name: '',
  department: '',
})

interface FailedCourseDelete {
  name: string
  reason: string
}

function isDialogDismissed(error: unknown) {
  return error === 'cancel' || error === 'close'
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.trim()) {
    return error.message
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string' &&
    error.message.trim()
  ) {
    return error.message
  }
  return fallback
}

function getDeleteErrorMessage(error: unknown) {
  return getErrorMessage(error, '删除失败，请稍后重试').replace(/\s+/g, ' ').trim()
}

function formatCourseNames(names: string[], limit = 3) {
  const shownNames = names.slice(0, limit).join('、')
  return names.length > limit ? `${shownNames} 等 ${names.length} 门课程` : shownNames
}

function getBatchFailureReason(failedCourses: FailedCourseDelete[]) {
  const reasons = Array.from(new Set(failedCourses.map((course) => course.reason)))
  return reasons.length === 1 ? reasons[0] : '请检查课程关联数据后重试'
}

function showDeleteSuccess(message: string) {
  ElMessage.closeAll()
  ElMessage.success({ message, showClose: true })
}

function showDeleteWarning(message: string) {
  ElMessage.closeAll()
  ElMessage.warning({ message, duration: 5000, showClose: true })
}

function showDeleteError(message: string) {
  ElMessage.closeAll()
  ElMessage.error({ message, duration: 5000, showClose: true })
}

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
  } catch {
    ElMessage.error('课程添加失败，请稍后重试')
  } finally {
    adding.value = false
  }
}

// 打开修改对话框
function openEditDialog(row: Course) {
  editingCourseId.value = row.id
  editForm.name = row.name
  editForm.department = row.department
  showEditDialog.value = true
  void loadDepartments()
}

// 处理修改课程
const editing = ref(false)
async function handleEditCourse() {
  if (!editForm.name.trim()) {
    ElMessage.warning('请输入课程名称')
    return
  }
  if (!editForm.department.trim()) {
    ElMessage.warning('请选择院系')
    return
  }
  if (!editingCourseId.value) {
    ElMessage.error('课程ID不存在')
    return
  }

  editing.value = true
  try {
    await adminUpdateCourse(editingCourseId.value, {
      name: editForm.name.trim(),
      department: editForm.department.trim(),
    })
    ElMessage.success('课程修改成功')
    showEditDialog.value = false
    await loadCourses()
  } catch (error: unknown) {
    ElMessage.error(getErrorMessage(error, '课程修改失败，请稍后重试'))
  } finally {
    editing.value = false
  }
}

// 处理删除课程
async function handleDeleteCourse(row: Course) {
  try {
    await ElMessageBox.confirm(`确定要删除课程「${row.name}」吗？此操作不可恢复。`, '删除确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })

    await adminDeleteCourse(row.id)
    showDeleteSuccess(`已删除课程「${row.name}」`)
    await loadCourses()
  } catch (error: unknown) {
    if (!isDialogDismissed(error)) {
      showDeleteError(`无法删除「${row.name}」：${getDeleteErrorMessage(error)}`)
    }
  }
}

// 切换批量删除模式
function toggleBatchMode() {
  isBatchMode.value = !isBatchMode.value
  if (!isBatchMode.value) {
    multipleSelection.value = []
    coursesTableRef.value?.clearSelection()
  }
}

// 处理表格选择变化
function handleSelectionChange(selection: Course[]) {
  multipleSelection.value = selection
}

// 批量删除课程
const batchDeleting = ref(false)
async function handleBatchDelete() {
  if (multipleSelection.value.length === 0) {
    ElMessage.warning('请至少选择一门课程')
    return
  }

  try {
    await ElMessageBox.confirm(
      `确定要删除选中的 ${multipleSelection.value.length} 门课程吗？此操作不可恢复。`,
      '批量删除确认',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )

    batchDeleting.value = true
    const failedCourses: FailedCourseDelete[] = []
    const successCourses: string[] = []

    // 逐个删除选中的课程
    for (const course of multipleSelection.value) {
      try {
        await adminDeleteCourse(course.id)
        successCourses.push(course.name)
      } catch (error: unknown) {
        failedCourses.push({
          name: course.name,
          reason: getDeleteErrorMessage(error),
        })
      }
    }

    // 显示删除结果
    if (successCourses.length > 0 && failedCourses.length === 0) {
      // 全部成功
      showDeleteSuccess(`已删除 ${successCourses.length} 门课程`)
    } else if (successCourses.length > 0 && failedCourses.length > 0) {
      // 部分成功
      showDeleteWarning(
        `删除完成：成功 ${successCourses.length} 门，失败 ${failedCourses.length} 门。失败课程：${formatCourseNames(
          failedCourses.map((course) => course.name),
        )}。${getBatchFailureReason(failedCourses)}`,
      )
    } else {
      // 全部失败
      showDeleteError(
        `删除失败：${formatCourseNames(failedCourses.map((course) => course.name))}。${getBatchFailureReason(
          failedCourses,
        )}`,
      )
    }

    // 退出批量模式并刷新列表
    isBatchMode.value = false
    multipleSelection.value = []
    coursesTableRef.value?.clearSelection()
    await loadCourses()
  } catch (error: unknown) {
    if (!isDialogDismissed(error)) {
      ElMessage.error(getErrorMessage(error, '批量删除失败，请稍后重试'))
    }
  } finally {
    batchDeleting.value = false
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
          <el-button :type="isBatchMode ? 'danger' : 'warning'" @click="toggleBatchMode">
            {{ isBatchMode ? '取消批量' : '批量删除' }}
          </el-button>
          <el-button
            v-if="isBatchMode"
            type="danger"
            :loading="batchDeleting"
            :disabled="multipleSelection.length === 0"
            @click="handleBatchDelete"
          >
            删除选中 ({{ multipleSelection.length }})
          </el-button>
        </div>
      </div>

      <div class="filter-meta">
        <span>课程名称：{{ courseNameKeyword || '不限' }}</span>
      </div>
    </el-card>

    <el-card shadow="never" class="table-card">
      <el-table
        ref="coursesTableRef"
        v-loading="loading"
        :data="courses"
        empty-text="暂无课程数据"
        class="courses-table"
        @selection-change="handleSelectionChange"
      >
        <el-table-column v-if="isBatchMode" type="selection" width="55" />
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
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="openEditDialog(row)"> 修改 </el-button>
            <el-button type="danger" size="small" @click="handleDeleteCourse(row)">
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
        <el-button type="primary" :loading="adding" @click="handleAddCourse"> 确定 </el-button>
      </template>
    </el-dialog>

    <!-- 修改课程对话框 -->
    <el-dialog v-model="showEditDialog" title="修改课程" width="500px">
      <el-form :model="editForm" label-width="80px">
        <el-form-item label="课程名称" required>
          <el-input v-model="editForm.name" placeholder="请输入课程名称" />
        </el-form-item>
        <el-form-item label="院系" required>
          <el-select
            v-model="editForm.department"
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
        <el-button @click="showEditDialog = false">取消</el-button>
        <el-button type="primary" :loading="editing" @click="handleEditCourse"> 确定 </el-button>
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
