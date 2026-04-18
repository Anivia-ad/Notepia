<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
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

const route = useRoute()
const router = useRouter()

const formRef = ref<FormInstance>()
const fileInputRef = ref<HTMLInputElement>()
const courses = ref<Course[]>([])
const loadingCourses = ref(false)
const submitting = ref(false)
const importing = ref(false)
const isDragging = ref(false)
const importedFileName = ref('')
const maxMarkdownFileSize = 2 * 1024 * 1024
const draftStorageKey = 'notepia:note-publish-draft'

const form = reactive<NoteCreateRequest>({
  title: '',
  content: '',
  courseId: 0,
})

interface NotePublishDraft {
  title: string
  content: string
  courseId: number
  savedAt: string
}

const hasDraftContent = computed(() => {
  return Boolean(form.title.trim() || form.content.trim() || form.courseId > 0)
})

const rules: FormRules<NoteCreateRequest> = {
  title: [
    { required: true, message: '请输入标题', trigger: 'blur' },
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
  content: [{ required: true, message: '请输入正文', trigger: 'blur' }],
}

function parseCourseId(value: unknown) {
  const parsed = Number(Array.isArray(value) ? value[0] : value)

  if (!Number.isInteger(parsed) || parsed < 1) {
    return 0
  }

  return parsed
}

function getDraftSavedTime(savedAt: string) {
  const date = new Date(savedAt)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function loadDraft() {
  const draftText = localStorage.getItem(draftStorageKey)

  if (!draftText) {
    return
  }

  try {
    const draft = JSON.parse(draftText) as Partial<NotePublishDraft>

    if (typeof draft.title === 'string') {
      form.title = draft.title
    }

    if (typeof draft.content === 'string') {
      form.content = draft.content
    }

    if (typeof draft.courseId === 'number' && draft.courseId > 0) {
      form.courseId = draft.courseId
    }

    const savedTime = typeof draft.savedAt === 'string' ? getDraftSavedTime(draft.savedAt) : ''
    ElMessage.success(savedTime ? `已恢复 ${savedTime} 的草稿` : '已恢复草稿')
  } catch {
    localStorage.removeItem(draftStorageKey)
  }
}

function saveDraft() {
  if (!hasDraftContent.value) {
    ElMessage.warning('暂无可保存的草稿内容')
    return
  }

  const draft: NotePublishDraft = {
    title: form.title,
    content: form.content,
    courseId: form.courseId,
    savedAt: new Date().toISOString(),
  }

  localStorage.setItem(draftStorageKey, JSON.stringify(draft))
  ElMessage.success('草稿已暂存到本机')
}

function clearDraft() {
  localStorage.removeItem(draftStorageKey)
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
      content: form.content.trim(),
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
  void router.push('/notes')
}

function isMarkdownFile(file: File) {
  const fileName = file.name.toLowerCase()
  return fileName.endsWith('.md') || fileName.endsWith('.markdown')
}

function getTitleFromFileName(fileName: string) {
  return fileName.replace(/\.(md|markdown)$/i, '').trim()
}

function validateMarkdownFile(file: File) {
  if (!isMarkdownFile(file)) {
    ElMessage.error('请选择 .md 或 .markdown 文件')
    return false
  }

  if (file.size > maxMarkdownFileSize) {
    ElMessage.error('Markdown 文件不能超过 2MB')
    return false
  }

  return true
}

function importMarkdownFile(file: File) {
  if (!validateMarkdownFile(file)) {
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
      form.title = getTitleFromFileName(file.name)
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
      <p class="eyebrow">发布笔记</p>
      <h1>写下这门课最有价值的部分</h1>
      <p class="summary">选择课程，整理 Markdown 正文，发布后同学可以在笔记广场阅读。</p>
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

        <el-icon class="import-icon">
          <UploadFilled />
        </el-icon>

        <div class="import-copy">
          <strong>{{ importing ? '正在读取 Markdown 文件' : '拖入 Markdown 文件' }}</strong>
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
          preview-theme="github"
          code-theme="github"
          :toolbars-exclude="['github']"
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
  padding: 32px 20px 48px;
}

.publish-header {
  margin-bottom: 24px;
}

.eyebrow {
  margin: 0 0 8px;
  color: #2f6f73;
  font-weight: 700;
}

.publish-header h1 {
  margin: 0;
  color: #172026;
  font-size: 32px;
  line-height: 1.25;
}

.summary {
  margin: 12px 0 0;
  color: #5f6b76;
}

.publish-form {
  border: 1px solid #d9e1e8;
  border-radius: 8px;
  padding: 24px;
  background: #ffffff;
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
  min-height: 92px;
  margin: 4px 0 18px;
  border: 1px dashed #8fb7aa;
  border-radius: 8px;
  padding: 18px;
  background: #f4faf7;
  color: #244743;
  cursor: pointer;
  transition:
    border-color 0.18s ease,
    background 0.18s ease,
    transform 0.18s ease;
}

.markdown-import:hover,
.markdown-import:focus-visible,
.markdown-import.is-dragging {
  border-color: #2f6f73;
  background: #e9f5ef;
  outline: none;
  transform: translateY(-1px);
}

.file-input {
  display: none;
}

.import-icon {
  flex: 0 0 auto;
  width: 46px;
  height: 46px;
  border-radius: 8px;
  background: #2f6f73;
  color: #ffffff;
  font-size: 24px;
}

.import-copy {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.import-copy strong {
  color: #172026;
  font-size: 16px;
}

.import-copy span {
  color: #5f6b76;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

:deep(.md-editor) {
  min-height: 560px;
  border-radius: 8px;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 20px;
}

@media (max-width: 760px) {
  .publish-page {
    padding: 24px 16px 36px;
  }

  .publish-header h1 {
    font-size: 26px;
  }

  .publish-form {
    padding: 18px;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .markdown-import {
    align-items: flex-start;
  }

  :deep(.md-editor) {
    min-height: 420px;
  }

  .form-actions {
    flex-direction: column-reverse;
  }

  .form-actions .el-button {
    width: 100%;
    margin-left: 0;
  }
}
</style>
