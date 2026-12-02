<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { MdEditor } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import { listCourse } from '@/api/course'
import { getNoteEditDetail, updateNote } from '@/api/note'
import type { Course } from '@/types/course'
import type { NoteDetail, NoteUpdateRequest } from '@/types/note'
import { useAuthStore } from '@/stores/auth'
import {
  MOBILE_MD_EDITOR_TOOLBARS_EXCLUDE,
  useMobileViewport,
} from '@/composables/useMobileViewport'
import { useUiPreferencesStore } from '@/stores/uiPreferences'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { isMobile } = useMobileViewport()
const { markdownTheme, markdownPreviewTheme, markdownCodeTheme } =
  storeToRefs(useUiPreferencesStore())

const formRef = ref<FormInstance>()
const courses = ref<Course[]>([])
const note = ref<NoteDetail>()
const loading = ref(false)
const loadingCourses = ref(false)
const submitting = ref(false)
const errorMessage = ref('')

const form = reactive<NoteUpdateRequest>({
  title: '',
  content: '',
  courseId: 0,
})

const pageTitle = computed(() => {
  return note.value ? `编辑：${note.value.title}` : '编辑笔记'
})

function parseNoteId() {
  const id = Number(route.params.id)
  return Number.isInteger(id) && id > 0 ? id : undefined
}

function validateNonBlankText(message: string) {
  return (_rule: unknown, value: string) => {
    if (!value || !value.trim()) {
      return Promise.reject(new Error(message))
    }

    return Promise.resolve()
  }
}

const rules: FormRules<NoteUpdateRequest> = {
  title: [
    { asyncValidator: validateNonBlankText('请输入标题'), trigger: 'blur' },
    { max: 200, message: '标题长度不能超过200字符', trigger: 'blur' },
  ],
  courseId: [
    {
      validator: (_rule, value, callback) => {
        if (!value || value < 1) {
          callback(new Error('请选择课程'))
          return
        }

        callback()
      },
      trigger: 'change',
    },
  ],
  content: [{ asyncValidator: validateNonBlankText('请输入正文'), trigger: 'blur' }],
}

async function loadCourses() {
  loadingCourses.value = true

  try {
    courses.value = await listCourse()
  } finally {
    loadingCourses.value = false
  }
}

async function loadNote() {
  const id = parseNoteId()

  if (!id) {
    errorMessage.value = '笔记不存在'
    return
  }

  loading.value = true
  errorMessage.value = ''

  try {
    const detail = await getNoteEditDetail(id)
    const loginUser = authStore.loginUser

    if (!loginUser || loginUser.userId !== detail.userId) {
      errorMessage.value = '只能编辑自己发布的笔记'
      return
    }

    note.value = detail
    form.title = detail.title
    form.content = detail.content
    form.courseId = detail.courseId
  } catch (error) {
    note.value = undefined
    errorMessage.value = error instanceof Error ? error.message : '笔记加载失败'
  } finally {
    loading.value = false
  }
}

async function handleSubmit() {
  if (!formRef.value || !note.value) {
    return
  }

  const id = parseNoteId()
  if (!id) {
    errorMessage.value = '笔记不存在'
    return
  }

  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) {
    return
  }

  submitting.value = true

  try {
    await updateNote(id, {
      title: form.title.trim(),
      content: form.content,
      courseId: form.courseId,
    })

    ElMessage.success('笔记已更新')
    await router.push(`/notes/${id}`)
  } finally {
    submitting.value = false
  }
}

function handleCancel() {
  if (note.value) {
    void router.back()
  }
}

onMounted(() => {
  void loadCourses()
  void loadNote()
})
</script>

<template>
  <main class="edit-page">
    <section class="edit-header">
      <h1>{{ pageTitle }}</h1>
      <p class="summary">更新标题、课程和 Markdown 正文，保存后会回到笔记详情页。</p>
    </section>

    <el-skeleton v-if="loading" :rows="8" animated class="edit-state" />

    <el-alert
      v-else-if="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="edit-state"
    >
      <template #title>
        <div class="alert-row">
          <span>{{ errorMessage }}</span>
          <el-button size="small" type="primary" plain @click="loadNote">重新加载</el-button>
        </div>
      </template>
    </el-alert>

    <el-form
      v-else
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      class="edit-form"
    >
      <div class="form-grid">
        <el-form-item label="标题" prop="title">
          <el-input
            v-model="form.title"
            maxlength="200"
            show-word-limit
            size="large"
            placeholder="请输入笔记标题"
          />
        </el-form-item>

        <el-form-item label="课程" prop="courseId">
          <el-select
            v-model="form.courseId"
            class="course-select"
            filterable
            size="large"
            :loading="loadingCourses"
            placeholder="请选择课程"
          >
            <el-option
              v-for="course in courses"
              :key="course.id"
              :label="`${course.name} · ${course.department}`"
              :value="course.id"
            />
          </el-select>
        </el-form-item>
      </div>

      <el-form-item label="Markdown 正文" prop="content">
        <MdEditor
          v-model="form.content"
          language="zh-CN"
          :theme="markdownTheme"
          :preview-theme="markdownPreviewTheme"
          :code-theme="markdownCodeTheme"
          :preview="!isMobile"
          :toolbars-exclude="isMobile ? MOBILE_MD_EDITOR_TOOLBARS_EXCLUDE : ['github']"
          placeholder="# 修改你的课堂笔记"
        />
      </el-form-item>

      <div class="form-actions">
        <el-button size="large" @click="handleCancel">取消</el-button>
        <el-button type="primary" size="large" :loading="submitting" @click="handleSubmit">
          保存修改
        </el-button>
      </div>
    </el-form>
  </main>
</template>

<style scoped>
.edit-page {
  width: min(1120px, 100%);
  margin: 0 auto;
  padding: 32px 24px 64px;
}

.edit-header {
  margin-bottom: 24px;
}

.edit-header h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.22;
  overflow-wrap: anywhere;
}

.summary {
  margin: 8px 0 0;
  max-width: 65ch;
  color: var(--app-subtle);
  font-size: 15px;
  line-height: 1.65;
}

.edit-state {
  margin-top: 20px;
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.edit-form {
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  padding: 24px;
  background: var(--app-surface);
}

.form-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(260px, 0.8fr);
  gap: 16px;
}

.course-select {
  width: 100%;
}

:deep(.md-editor) {
  min-height: 540px;
  border-radius: var(--radius-md);
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 20px;
}

@media (max-width: 767px) {
  .edit-page {
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .edit-header h1 {
    font-size: 26px;
  }

  .edit-form {
    padding: 16px;
  }

  .edit-form :deep(.el-form-item__content) {
    min-width: 0;
  }

  .edit-form :deep(.el-input__wrapper),
  .edit-form :deep(.el-select__wrapper),
  .alert-row :deep(.el-button) {
    min-height: var(--touch-target-min);
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  :deep(.md-editor) {
    min-height: 400px;
  }

  .form-actions {
    flex-direction: column-reverse;
    padding-bottom: var(--safe-area-bottom);
  }

  .form-actions .el-button {
    width: 100%;
    min-height: var(--touch-target-min);
    margin-left: 0;
  }
}
</style>
