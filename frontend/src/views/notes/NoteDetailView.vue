<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import { MdPreview } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import { getNoteDetail } from '@/api/note'
import type { NoteDetail } from '@/types/note'
import NoteAiPanel from '@/components/notes/NoteAiPanel.vue'
import NoteCommentsSection from '@/components/notes/NoteCommentsSection.vue'
import { useUiPreferencesStore } from '@/stores/uiPreferences'
import { initWeChatShare, sanitizeShareDescription } from '@/utils/wechat'

const route = useRoute()
const router = useRouter()
const { markdownTheme, markdownPreviewTheme, markdownCodeTheme } = storeToRefs(useUiPreferencesStore())

const note = ref<NoteDetail>()
const loading = ref(false)
const errorMessage = ref('')
const normalizedContent = computed(() => normalizeMarkdownContent(note.value?.content ?? ''))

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

const noteId = computed(() => {
  const id = Number(route.params.id)
  return Number.isInteger(id) && id > 0 ? id : 0
})

function formatTime(value?: string) {
  return value ? value.replace('T', ' ') : ''
}

async function loadNote() {
  const requestedId = noteId.value
  if (!requestedId) {
    errorMessage.value = '笔记不存在'
    return
  }

  loading.value = true
  errorMessage.value = ''

  try {
    const detail = await getNoteDetail(requestedId)
    if (requestedId !== noteId.value) {
      return
    }
    note.value = detail
    if (detail) {
      void initWeChatShare({
        title: detail.title || 'NotePia 校园精选笔记',
        desc: sanitizeShareDescription(
          detail.content,
          60,
          '点击阅读同学分享的 Markdown 笔记',
        ),
      })
    }
  } catch (error) {
    if (requestedId !== noteId.value) {
      return
    }
    note.value = undefined
    errorMessage.value = error instanceof Error ? error.message : '笔记详情加载失败'
    void initWeChatShare()
  } finally {
    if (requestedId === noteId.value) {
      loading.value = false
    }
  }
}

watch(
  noteId,
  () => {
    void loadNote()
  },
  { immediate: true },
)
</script>

<template>
  <main class="note-detail-page">
    <el-button class="back-button" plain @click="router.back()">返回</el-button>

    <el-skeleton v-if="loading" :rows="8" animated class="detail-state" />

    <el-alert
      v-else-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="detail-state"
    />

    <template v-else-if="note">
      <article class="note-detail">
        <header class="note-header">
          <p class="eyebrow">{{ note.courseName }}</p>
          <h1>{{ note.title }}</h1>

          <div class="note-meta">
            <span>{{ note.nickname?.trim() || note.username }}</span>
            <span>{{ formatTime(note.createTime) }}</span>
            <span>浏览 {{ note.viewCount }}</span>
          </div>
        </header>

        <el-empty v-if="!normalizedContent" description="正文为空" />

        <section v-else class="markdown-content-mask">
          <MdPreview
            :model-value="normalizedContent"
            language="zh-CN"
            :theme="markdownTheme"
            :preview-theme="markdownPreviewTheme"
            :code-theme="markdownCodeTheme"
          />
        </section>
      </article>

      <NoteCommentsSection :note-id="noteId" />
      <NoteAiPanel :note-id="noteId" />
    </template>
  </main>
</template>

<style scoped>
.note-detail-page {
  width: min(1440px, 100%);
  margin: 0 auto;
  padding: 44px 24px 72px;
}

.detail-state {
  margin-top: 20px;
}

.back-button {
  border-color: var(--app-border);
  background: var(--app-surface);
  color: var(--app-muted);
  font-weight: 600;
}

.note-detail {
  margin-top: 28px;
}

.note-header {
  max-width: 980px;
  margin-bottom: 30px;
}

.eyebrow {
  margin: 0 0 8px;
  color: var(--app-accent);
  font-weight: 700;
}

.note-detail h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 40px;
  font-weight: 650;
  letter-spacing: 0;
  line-height: 1.24;
  text-wrap: balance;
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 18px 0 0;
  color: var(--app-muted);
  font-size: 14px;
}

.note-meta span {
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 5px 10px;
  background: var(--app-surface);
}

.markdown-content-mask {
  position: relative;
  overflow: clip;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 34px 36px 42px;
  background: var(--app-surface);
  box-shadow: var(--app-shadow-soft);
}

.markdown-content-mask :deep(.md-editor),
.markdown-content-mask :deep(.md-editor-previewOnly),
.markdown-content-mask :deep(.md-editor-content),
.markdown-content-mask :deep(.md-editor-preview) {
  background: transparent;
}

.markdown-content-mask :deep(.md-editor-preview-wrapper) {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: none;
  padding: 0;
  background: transparent;
  color: var(--app-text);
  font-size: 17px;
  line-height: 1.86;
}

.markdown-content-mask :deep(.md-editor-preview) {
  width: 100%;
  max-width: none;
}

.markdown-content-mask :deep(.md-editor-preview h1),
.markdown-content-mask :deep(.md-editor-preview h2),
.markdown-content-mask :deep(.md-editor-preview h3) {
  letter-spacing: 0;
  color: var(--app-heading);
}

.markdown-content-mask :deep(.md-editor-preview h1) {
  border-bottom-color: var(--app-border);
  font-size: 32px;
}

.markdown-content-mask :deep(.md-editor-preview h2) {
  margin-top: 34px;
  border-bottom-color: var(--app-border);
  font-size: 26px;
}

.markdown-content-mask :deep(.md-editor-preview h3) {
  margin-top: 26px;
  font-size: 21px;
}

.markdown-content-mask :deep(.md-editor-preview p),
.markdown-content-mask :deep(.md-editor-preview li) {
  color: var(--app-text);
}

.markdown-content-mask :deep(.md-editor-preview blockquote) {
  border-left: 4px solid var(--app-accent);
  border-radius: 0 8px 8px 0;
  background: var(--app-accent-soft);
  color: var(--app-subtle);
}

.markdown-content-mask :deep(.md-editor-preview table) {
  display: table;
  width: 100%;
}

.markdown-content-mask :deep(.md-editor-preview pre) {
  border-radius: 8px;
}

.markdown-content-mask :deep(.md-editor-preview .md-editor-code .md-editor-code-head) {
  position: static;
  z-index: auto;
}

@media (max-width: 760px) {
  .note-detail-page {
    padding: 28px 16px 48px;
  }

  .note-detail h1 {
    font-size: 30px;
  }

  .markdown-content-mask {
    padding: 24px 18px 32px;
  }

  .markdown-content-mask :deep(.md-editor-preview-wrapper) {
    font-size: 16px;
  }
}

</style>
