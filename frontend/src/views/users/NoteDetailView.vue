<script setup lang="ts">
import MarkdownIt from 'markdown-it'
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getNoteDetail } from '@/api/note'
import type { NoteDetail } from '@/types/note'

const route = useRoute()
const router = useRouter()

const note = ref<NoteDetail>()
const loading = ref(false)
const errorMessage = ref('')
const renderedContent = ref('')

const baseMarkdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
})

let mathMarkdownPromise: Promise<MarkdownIt> | undefined

function createMarkdown() {
  return new MarkdownIt({
    html: false,
    linkify: true,
    breaks: true,
  })
}

async function getMathMarkdown() {
  if (!mathMarkdownPromise) {
    mathMarkdownPromise = Promise.all([
      import('markdown-it-texmath'),
      import('katex/dist/katex.min.css'),
    ]).then(([texmathModule]) => {
      const markdown = createMarkdown()

      markdown.use(texmathModule.default, {
        delimiters: 'dollars',
        katexOptions: {
          throwOnError: false,
          strict: false,
          trust: false,
          output: 'htmlAndMathml',
        },
      })

      return markdown
    })
  }

  return mathMarkdownPromise
}

async function renderNoteContent(content?: string) {
  if (!content?.trim()) {
    renderedContent.value = ''
    return
  }

  const normalizedContent = normalizeMarkdownContent(content)

  if (!hasMathContent(normalizedContent)) {
    renderedContent.value = baseMarkdown.render(normalizedContent)
    return
  }

  const mathMarkdown = await getMathMarkdown()
  renderedContent.value = mathMarkdown.render(normalizedContent)
}

function hasMathContent(content: string) {
  return /(^|[^\\])\$\$[\s\S]+?[^\\]\$\$/.test(content) || /(^|[^\\])\$[^\s$][\s\S]*?[^\\\s]\$/.test(content)
}

function normalizeMarkdownContent(content: string) {
  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
  const indents = lines
    .filter((line) => line.trim())
    .map((line) => line.match(/^[ \t]*/)?.[0].replace(/\t/g, '    ').length ?? 0)
    .filter((indent) => indent >= 8)

  if (!indents.length) {
    return lines.join('\n').trim()
  }

  const sharedIndent = Math.min(...indents)

  return lines
    .map((line) => {
      if (!line.trim()) {
        return ''
      }

      const leadingWhitespace = line.match(/^[ \t]*/)?.[0] ?? ''
      const normalizedLength = leadingWhitespace.replace(/\t/g, '    ').length

      if (normalizedLength < sharedIndent) {
        return line
      }

      return line
        .slice(leadingWhitespace.length)
        .padStart(normalizedLength - sharedIndent + line.trimStart().length)
    })
    .join('\n')
    .trim()
}

function parseNoteId() {
  const id = Number(route.params.id)
  return Number.isInteger(id) && id > 0 ? id : undefined
}

function formatTime(value?: string) {
  return value ? value.replace('T', ' ') : ''
}

async function loadNote() {
  const id = parseNoteId()

  if (!id) {
    errorMessage.value = '笔记不存在'
    return
  }

  loading.value = true
  errorMessage.value = ''
  renderedContent.value = ''

  try {
    note.value = await getNoteDetail(id)
    await renderNoteContent(note.value.content)
  } catch (error) {
    note.value = undefined
    renderedContent.value = ''
    errorMessage.value = error instanceof Error ? error.message : '笔记详情加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadNote()
})
</script>

<template>
  <main class="note-detail-page">
    <el-button plain @click="router.back()">返回</el-button>

    <el-skeleton v-if="loading" :rows="8" animated class="detail-state" />

    <el-alert
      v-else-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="detail-state"
    />

    <article v-else-if="note" class="note-detail">
      <p class="eyebrow">{{ note.courseName }}</p>
      <h1>{{ note.title }}</h1>

      <div class="note-meta">
        <span>{{ note.username }}</span>
        <span>{{ formatTime(note.createTime) }}</span>
        <span>浏览 {{ note.viewCount }}</span>
      </div>

      <el-empty v-if="!renderedContent" description="正文为空" />

      <section v-else class="markdown-content-mask">
        <div class="markdown-body" v-html="renderedContent"></div>
      </section>
    </article>
  </main>
</template>

<style scoped>
.note-detail-page {
  width: min(920px, 100%);
  margin: 0 auto;
  padding: 32px 20px;
}

.detail-state {
  margin-top: 20px;
}

.note-detail {
  margin-top: 20px;
}

.eyebrow {
  margin: 0 0 8px;
  color: #2f6f73;
  font-weight: 700;
}

.note-detail h1 {
  margin: 0;
  color: #172026;
  font-size: 32px;
  line-height: 1.25;
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin: 14px 0 28px;
  color: #66717d;
  font-size: 14px;
}

.markdown-body {
  position: relative;
  z-index: 1;
  color: #172026;
  line-height: 1.75;
}

.markdown-content-mask {
  position: relative;
  overflow: hidden;
  border: 1px solid #d6e1e5;
  border-radius: 8px;
  padding: 24px;
  background: #ffffff;
}

.markdown-content-mask::before {
  position: absolute;
  inset: 0;
  z-index: 0;
  background:
    linear-gradient(180deg, rgba(47, 111, 115, 0.08), rgba(47, 111, 115, 0)),
    radial-gradient(circle at top right, rgba(47, 111, 115, 0.12), transparent 34%),
    repeating-linear-gradient(
      0deg,
      rgba(23, 32, 38, 0.03),
      rgba(23, 32, 38, 0.03) 1px,
      transparent 1px,
      transparent 28px
    );
  content: '';
  pointer-events: none;
}

.markdown-body :deep(table) {
  width: 100%;
  margin: 16px 0 24px;
  border-collapse: collapse;
  overflow: hidden;
  border: 1px solid #cfd9df;
  border-radius: 8px;
  background: #ffffff;
}

.markdown-body :deep(th),
.markdown-body :deep(td) {
  border: 1px solid #cfd9df;
  padding: 10px 12px;
  text-align: left;
  vertical-align: top;
}

.markdown-body :deep(th) {
  background: #eef5f5;
  color: #172026;
  font-weight: 700;
}

.markdown-body :deep(tr:nth-child(even) td) {
  background: #f8fbfb;
}

.markdown-body :deep(code) {
  border-radius: 4px;
  padding: 2px 4px;
  background: #eef3f5;
  color: #0f4c5c;
  font-family: Consolas, 'Courier New', monospace;
  font-size: 0.92em;
}

.markdown-body :deep(pre) {
  overflow-x: auto;
  margin: 12px 0 24px;
  border: 1px solid #cfd9df;
  border-radius: 8px;
  padding: 16px;
  background: #102027;
}

.markdown-body :deep(pre code) {
  display: block;
  min-width: max-content;
  border-radius: 0;
  padding: 0;
  background: transparent;
  color: #f3f7f7;
  font-size: 14px;
  line-height: 1.7;
  white-space: pre;
}

.markdown-body :deep(blockquote) {
  margin: 16px 0 24px;
  border-left: 4px solid #2f6f73;
  padding: 10px 14px;
  background: #f3f8f8;
  color: #42515a;
}

.markdown-body :deep(blockquote p) {
  margin: 0;
}

.markdown-body :deep(.katex) {
  font-size: 1.04em;
}

.markdown-body :deep(.katex-display) {
  overflow-x: auto;
  overflow-y: hidden;
  margin: 18px 0 24px;
  padding: 8px 0;
}

.markdown-body :deep(.katex-display > .katex) {
  display: inline-block;
  min-width: max-content;
}
</style>
