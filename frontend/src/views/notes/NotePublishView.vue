<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { UploadFilled } from '@element-plus/icons-vue'
import { MdEditor } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import { listCourse } from '@/api/course'
import { createNote } from '@/api/note'
import type { Course } from '@/types/course'
import type { NoteCreateRequest } from '@/types/note'
import { getMarkdownTitleFromFileName, validateMarkdownFile } from '@/utils/markdownImport'
import {
  clearNotePublishDraft,
  getDraftSavedTime,
  hasNotePublishDraftContent,
  loadNotePublishDraft,
  saveNotePublishDraft,
} from '@/utils/noteDraft'
import {
  MOBILE_MD_EDITOR_TOOLBARS_EXCLUDE,
  useMobileViewport,
} from '@/composables/useMobileViewport'
import { useUiPreferencesStore } from '@/stores/uiPreferences'

const route = useRoute()
const router = useRouter()
const { isMobile } = useMobileViewport()
const { markdownTheme, markdownPreviewTheme, markdownCodeTheme } =
  storeToRefs(useUiPreferencesStore())

const formRef = ref<FormInstance>()
const fileInputRef = ref<HTMLInputElement>()
const courses = ref<Course[]>([])
const loadingCourses = ref(false)
const submitting = ref(false)
const importing = ref(false)
const isDragging = ref(false)
const importedFileName = ref('')

const form = reactive<NoteCreateRequest>({
  title: '',
  content: '',
  courseId: 0,
})

const hasDraftContent = computed(() => {
  return hasNotePublishDraftContent(form)
})

function validateNonBlankText(message: string) {
  return (_rule: unknown, value: string) => {
    if (!value || !value.trim()) {
      return Promise.reject(new Error(message))
    }

    return Promise.resolve()
  }
}

const rules: FormRules<NoteCreateRequest> = {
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

function parseCourseId(value: unknown) {
  const parsed = Number(Array.isArray(value) ? value[0] : value)

  if (!Number.isInteger(parsed) || parsed < 1) {
    return 0
  }

  return parsed
}

function loadDraft() {
  const draft = loadNotePublishDraft()

  if (!draft) {
    return
  }

  form.title = draft.title
  form.content = draft.content
  form.courseId = draft.courseId

  const savedTime = getDraftSavedTime(draft.savedAt)
  ElMessage.success(savedTime ? `已恢复 ${savedTime} 的草稿` : '已恢复草稿')
}

function saveDraft() {
  if (!hasDraftContent.value) {
    ElMessage.warning('暂无可保存的草稿内容')
    return
  }

  saveNotePublishDraft(form)
  ElMessage.success('草稿已暂存到本机')
}

function clearDraft() {
  clearNotePublishDraft()
}

function resetEditorState() {
  form.title = ''
  form.content = ''
  form.courseId = 0
  importedFileName.value = ''
  isDragging.value = false
  void formRef.value?.clearValidate()
}

async function loadCourses() {
  loadingCourses.value = true

  try {
    courses.value = await listCourse()

    const queryCourseId = parseCourseId(route.query.courseId)
    if (queryCourseId > 0 && courses.value.some((course) => course.id === queryCourseId)) {
      form.courseId = queryCourseId
    }
  } finally {
    loadingCourses.value = false
  }
}

async function handleSubmit() {
  if (!formRef.value) {
    return
  }

  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) {
    return
  }

  submitting.value = true

  try {
    const result = await createNote({
      title: form.title.trim(),
      content: form.content,
      courseId: form.courseId,
    })

    clearDraft()
    ElMessage.success('笔记已发布')
    await router.push(`/notes/${result.id}`)
  } finally {
    submitting.value = false
  }
}

function handleCancel() {
  clearDraft()
  resetEditorState()
  void router.back()
}

function importMarkdownFile(file: File) {
  const validationResult = validateMarkdownFile(file)

  if (!validationResult.valid) {
    ElMessage.error(validationResult.message || 'Markdown 文件不符合要求')
    return
  }

  importing.value = true
  const reader = new FileReader()

  reader.onload = () => {
    const content = typeof reader.result === 'string' ? reader.result : ''

    if (!content.trim()) {
      ElMessage.error('Markdown 文件内容为空')
      importing.value = false
      return
    }

    form.content = content
    importedFileName.value = file.name

    if (!form.title.trim()) {
      form.title = getMarkdownTitleFromFileName(file.name)
    }

    ElMessage.success('Markdown 内容已导入')
    importing.value = false
    void formRef.value?.validateField('content').catch(() => undefined)
  }

  reader.onerror = () => {
    ElMessage.error('Markdown 文件读取失败')
    importing.value = false
  }

  reader.readAsText(file, 'UTF-8')
}

function handleFileSelect(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]

  if (file) {
    importMarkdownFile(file)
  }

  target.value = ''
}

function openFilePicker() {
  fileInputRef.value?.click()
}

function handleDrop(event: DragEvent) {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]

  if (file) {
    importMarkdownFile(file)
  }
}

onMounted(() => {
  loadDraft()
  void loadCourses()
})
</script>

<template>
  <main class="publish-page">
    <section class="publish-header">
      <h1>发布学习笔记</h1>
      <p class="summary">选择课程，整理或导入 Markdown 正文，发布后同学可在笔记广场阅读。</p>
    </section>

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="publish-form">
      <div class="form-grid">
        <el-form-item label="标题" prop="title">
          <el-input
            v-model="form.title"
            maxlength="200"
            show-word-limit
            size="large"
            placeholder="例如：数据库索引与执行计划整理"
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

      <section
        class="markdown-import"
        :class="{ 'is-dragging': isDragging }"
        role="button"
        tabindex="0"
        aria-label="拖入或选择 Markdown 文件导入"
        @click="openFilePicker"
        @keydown.enter.prevent="openFilePicker"
        @keydown.space.prevent="openFilePicker"
        @dragover.prevent="isDragging = true"
        @dragleave.prevent="isDragging = false"
        @drop.prevent="handleDrop"
      >
        <input
          ref="fileInputRef"
          class="file-input"
          type="file"
          accept=".md,.markdown,text/markdown,text/plain"
          @change="handleFileSelect"
        />

        <el-icon class="import-icon" aria-hidden="true">
          <UploadFilled />
        </el-icon>

        <div class="import-copy">
          <strong>{{ importing ? '正在读取 Markdown 文件' : '拖入或点击导入 Markdown 文件' }}</strong>
          <span>
            {{
              importedFileName
                ? `已导入：${importedFileName}`
                : '支持 .md / .markdown，文件内容会写入下方编辑器'
            }}
          </span>
        </div>
      </section>

      <el-form-item label="Markdown 正文" prop="content">
        <MdEditor
          v-model="form.content"
          language="zh-CN"
          :theme="markdownTheme"
          :preview-theme="markdownPreviewTheme"
          :code-theme="markdownCodeTheme"
          :preview="!isMobile"
          :toolbars-exclude="isMobile ? MOBILE_MD_EDITOR_TOOLBARS_EXCLUDE : ['github']"
          placeholder="# 写下你的课堂笔记"
          @on-save="saveDraft"
        />
      </el-form-item>

      <div class="form-actions">
        <el-button size="large" @click="handleCancel">取消</el-button>
        <el-button type="primary" size="large" :loading="submitting" @click="handleSubmit">
          发布笔记
        </el-button>
      </div>
    </el-form>
  </main>
</template>

<style scoped>
.publish-page {
  width: min(1120px, 100%);
  margin: 0 auto;
  padding: 32px 24px 64px;
}

.publish-header {
  margin-bottom: 24px;
}

.publish-header h1 {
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

.publish-form {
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

.markdown-import {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 88px;
  margin: 4px 0 18px;
  border: 1px dashed var(--app-brand);
  border-radius: var(--radius-md);
  padding: 16px 18px;
  background: var(--app-brand-soft);
  color: var(--app-text);
  cursor: pointer;
  transition:
    border-color 180ms var(--ease-out),
    background-color 180ms var(--ease-out),
    transform 180ms var(--ease-out);
}

.markdown-import:hover,
.markdown-import.is-dragging {
  border-color: var(--app-brand-hover);
  background: var(--app-brand-soft);
}

@media (prefers-reduced-motion: no-preference) {
  .markdown-import:hover,
  .markdown-import.is-dragging {
    transform: translateY(-1px);
  }
}

.file-input {
  display: none;
}

.import-icon {
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  background: var(--app-brand-fill);
  color: var(--app-on-brand);
  font-size: 22px;
}

.import-copy {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.import-copy strong {
  color: var(--app-heading);
  font-size: 15px;
  font-weight: 600;
}

.import-copy span {
  color: var(--app-subtle);
  font-size: 13px;
  line-height: 1.45;
  overflow-wrap: anywhere;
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
  .publish-page {
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .publish-header h1 {
    font-size: 26px;
  }

  .publish-form {
    padding: 16px;
  }

  .publish-form :deep(.el-form-item__content) {
    min-width: 0;
  }

  .publish-form :deep(.el-input__wrapper),
  .publish-form :deep(.el-select__wrapper) {
    min-height: var(--touch-target-min);
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .markdown-import {
    align-items: flex-start;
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
