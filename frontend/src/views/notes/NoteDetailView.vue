<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import { ChatDotRound } from '@element-plus/icons-vue'
import { MdCatalog, MdPreview, type HeadList } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import { getNoteDetail } from '@/api/note'
import type { NoteDetail } from '@/types/note'
import NoteAiPanel from '@/components/notes/NoteAiPanel.vue'
import NoteCommentsSection from '@/components/notes/NoteCommentsSection.vue'
import { useUiPreferencesStore } from '@/stores/uiPreferences'
import { initWeChatShare, sanitizeShareDescription } from '@/utils/wechat'

const route = useRoute()
const router = useRouter()
const { markdownTheme, markdownPreviewTheme, markdownCodeTheme } =
  storeToRefs(useUiPreferencesStore())

const note = ref<NoteDetail>()
const loading = ref(false)
const errorMessage = ref('')
const desktopDockOpen = ref(true)
const mobileDrawerOpen = ref(false)
const catalogHeadings = ref<HeadList[]>([])

const previewEditorId = 'notepia-note-preview'
const scrollElement = typeof document !== 'undefined' ? document.documentElement : undefined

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

function handleGetCatalog(list: HeadList[]) {
  catalogHeadings.value = list
}

function toggleDesktopDock() {
  desktopDockOpen.value = !desktopDockOpen.value
}

function openMobileDrawer() {
  mobileDrawerOpen.value = true
}

function closeMobileDrawer() {
  mobileDrawerOpen.value = false
}

function handleKeyboardShortcuts(event: KeyboardEvent) {
  if (event.key === 'Escape' && mobileDrawerOpen.value) {
    closeMobileDrawer()
    return
  }

  if (!event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
    return
  }

  if (event.key.toLowerCase() !== 'b') {
    return
  }

  event.preventDefault()
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    mobileDrawerOpen.value = !mobileDrawerOpen.value
  } else {
    toggleDesktopDock()
  }
}

async function loadNote() {
  const requestedId = noteId.value
  if (!requestedId) {
    errorMessage.value = '笔记不存在'
    return
  }

  loading.value = true
  errorMessage.value = ''
  catalogHeadings.value = []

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
  () => route.query.aiTab,
  (rawTab) => {
    const rawValue = Array.isArray(rawTab) ? rawTab[0] : rawTab
    if (rawValue === 'chat' || rawValue === 'mindmap') {
      desktopDockOpen.value = true
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        mobileDrawerOpen.value = true
      }
    }
  },
  { immediate: true },
)

watch(
  noteId,
  () => {
    void loadNote()
  },
  { immediate: true },
)

onMounted(() => {
  window.addEventListener('keydown', handleKeyboardShortcuts)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeyboardShortcuts)
})
</script>

<template>
  <main class="note-detail-page">
    <div class="detail-toolbar">
      <el-button class="back-button" plain @click="router.back()">返回</el-button>

      <el-button
        v-if="note && !loading && !errorMessage"
        class="desktop-dock-toggle"
        plain
        @click="toggleDesktopDock"
      >
        <el-icon aria-hidden="true"><ChatDotRound /></el-icon>
        <span>{{ desktopDockOpen ? '收起 AI 助手 (Ctrl+B)' : '展开 AI 助手 (Ctrl+B)' }}</span>
      </el-button>
    </div>

    <el-skeleton v-if="loading" :rows="8" animated class="detail-state" />

    <el-alert
      v-else-if="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="detail-state"
    >
      <template #title>
        <div class="alert-row">
          <span>{{ errorMessage }}</span>
          <el-button size="small" type="primary" plain @click="loadNote">重新加载</el-button>
        </div>
      </template>
    </el-alert>

    <template v-else-if="note">
      <div class="mobile-ai-bar">
        <span class="mobile-ai-hint">围绕当前笔记提问或生成思维导图</span>
        <el-button class="mobile-ai-trigger" type="primary" @click="openMobileDrawer">
          打开 AI 助手
        </el-button>
      </div>

      <div class="detail-grid" :class="{ 'is-dock-collapsed': !desktopDockOpen }">
        <div class="reading-column">
          <article class="reading-sheet">
            <header class="note-header">
              <h1>{{ note.title }}</h1>

              <p class="note-meta tabular-nums">
                <span>{{ note.courseName }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ note.nickname?.trim() || note.username }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ formatTime(note.createTime) }}</span>
                <span aria-hidden="true">·</span>
                <span>浏览 {{ note.viewCount }}</span>
              </p>
            </header>

            <el-empty v-if="!normalizedContent" description="正文为空" />

            <section v-else class="markdown-content-mask">
              <MdPreview
                :id="previewEditorId"
                :model-value="normalizedContent"
                language="zh-CN"
                :theme="markdownTheme"
                :preview-theme="markdownPreviewTheme"
                :code-theme="markdownCodeTheme"
                @on-get-catalog="handleGetCatalog"
              />
            </section>
          </article>

          <NoteCommentsSection :note-id="noteId" />
        </div>

        <aside
          v-show="!desktopDockOpen"
          class="reading-toc"
          aria-label="文章目录"
        >
          <p class="reading-toc-title">目录大纲</p>
          <MdCatalog
            v-if="catalogHeadings.length > 0"
            class="reading-catalog"
            :editor-id="previewEditorId"
            :scroll-element="scrollElement"
            :scroll-element-offset-top="84"
            :offset-top="100"
            :theme="markdownTheme"
          />
          <p v-else class="toc-empty">当前笔记暂无章节标题</p>

          <button type="button" class="toc-ai-trigger" @click="toggleDesktopDock">
            <el-icon aria-hidden="true"><ChatDotRound /></el-icon>
            <span>展开 AI 助手</span>
          </button>
        </aside>

        <NoteAiPanel
          v-show="desktopDockOpen || mobileDrawerOpen"
          :note-id="noteId"
          :mobile-open="mobileDrawerOpen"
          @collapse="desktopDockOpen = false"
          @close-mobile="closeMobileDrawer"
        />
      </div>

      <div
        v-if="mobileDrawerOpen"
        class="sheet-backdrop"
        aria-hidden="true"
        @click="closeMobileDrawer"
      />
    </template>
  </main>
</template>

<style scoped>
.note-detail-page {
  width: min(1320px, calc(100% - 144px));
  margin: 0 auto;
  padding: 24px 0 88px;
}

.detail-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
}

.detail-state {
  margin-top: 20px;
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.back-button,
.desktop-dock-toggle {
  border-color: var(--app-border);
  background: var(--app-surface);
  color: var(--app-text);
  font-weight: 600;
  border-radius: var(--radius-md);
}

.mobile-ai-bar {
  display: none;
}

.detail-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  align-items: start;
  gap: 24px;
}

.detail-grid.is-dock-collapsed {
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: 28px;
}

.reading-column {
  min-width: 0;
  display: grid;
  gap: 24px;
}

.reading-sheet {
  min-width: 0;
  width: 100%;
  max-width: 1008px;
  padding: 34px 44px 42px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  background: var(--app-surface);
}

.note-header {
  padding-bottom: 20px;
  border-bottom: 1px solid var(--app-border-soft);
  margin-bottom: 24px;
}

.note-header h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.24;
  text-wrap: balance;
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin: 12px 0 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

.markdown-content-mask {
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.markdown-content-mask :deep(.md-editor),
.markdown-content-mask :deep(.md-editor-previewOnly),
.markdown-content-mask :deep(.md-editor-content),
.markdown-content-mask :deep(.md-editor-preview) {
  background: transparent;
}

.markdown-content-mask :deep(.md-editor-preview-wrapper) {
  width: 100%;
  max-width: none;
  padding: 0;
  background: transparent;
  color: var(--app-text);
  font-size: 15px;
  line-height: 1.75;
}

.markdown-content-mask :deep(.md-editor-preview) {
  width: 100%;
  max-width: none;
}

.markdown-content-mask :deep(.md-editor-preview h1),
.markdown-content-mask :deep(.md-editor-preview h2),
.markdown-content-mask :deep(.md-editor-preview h3) {
  letter-spacing: -0.01em;
  color: var(--app-heading);
}

.markdown-content-mask :deep(.md-editor-preview h1) {
  border-bottom-color: var(--app-border-soft);
  font-size: 24px;
}

.markdown-content-mask :deep(.md-editor-preview h2) {
  margin-top: 28px;
  border-bottom-color: var(--app-border-soft);
  font-size: 20px;
  font-weight: 600;
}

.markdown-content-mask :deep(.md-editor-preview h3) {
  margin-top: 22px;
  font-size: 17px;
  font-weight: 600;
}

.markdown-content-mask :deep(.md-editor-preview p),
.markdown-content-mask :deep(.md-editor-preview li) {
  color: var(--app-text);
}

.markdown-content-mask :deep(.md-editor-preview blockquote) {
  border-left: 4px solid var(--app-brand);
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
  background: var(--app-brand-soft);
  color: var(--app-subtle);
}

.markdown-content-mask :deep(.md-editor-preview table) {
  display: block;
  max-width: 100%;
  overflow-x: auto;
}

.markdown-content-mask :deep(.md-editor-preview pre) {
  border-radius: var(--radius-md);
  font-family: var(--font-mono);
  font-size: 14px;
  line-height: 1.6;
}

.markdown-content-mask :deep(.md-editor-preview .md-editor-code .md-editor-code-head) {
  position: static;
  z-index: auto;
}

/* Sticky borderless TOC when AI dock is collapsed on desktop */
.reading-toc {
  position: sticky;
  top: 84px;
  max-height: calc(100vh - 108px);
  max-height: calc(100dvh - 108px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px 6px 4px 16px;
  border-left: 1px solid var(--app-border);
}

.reading-toc-title {
  margin: 0 0 12px;
  color: var(--app-heading);
  font-size: 13px;
  font-weight: 600;
}

.reading-catalog {
  margin-bottom: 16px;
  --md-color: var(--app-muted);
  --md-hover-color: var(--app-heading);
  --md-theme-color: var(--app-brand);
}

.reading-catalog :deep(.md-editor-catalog-link) {
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  line-height: 1.45;
}

.reading-catalog :deep(.md-editor-catalog-active > span) {
  color: var(--app-brand);
  font-weight: 600;
}

.toc-empty {
  margin: 0 0 16px;
  color: var(--app-muted);
  font-size: 13px;
}

.toc-ai-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface);
  color: var(--app-brand);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 160ms var(--ease-out),
    background-color 160ms var(--ease-out);
}

.toc-ai-trigger:hover {
  border-color: var(--app-brand);
  background: var(--app-brand-soft);
}

.sheet-backdrop {
  display: none;
}

@media (max-width: 1199px) {
  .note-detail-page {
    width: 100%;
    padding: 24px 24px 88px;
  }

  .detail-grid,
  .detail-grid.is-dock-collapsed {
    grid-template-columns: minmax(0, 1fr);
  }

  .reading-sheet {
    max-width: none;
  }

  .reading-toc {
    display: none !important;
  }
}

@media (max-width: 767px) {
  .note-detail-page {
    padding: 16px 16px calc(88px + var(--safe-area-bottom));
  }

  .back-button,
  .mobile-ai-trigger,
  .alert-row :deep(.el-button) {
    min-height: var(--touch-target-min);
    min-width: var(--touch-target-min);
  }

  .desktop-dock-toggle {
    display: none;
  }

  .mobile-ai-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 12px;
    padding: 12px 14px;
    margin-bottom: 16px;
    border: 1px solid var(--app-border);
    border-radius: var(--radius-md);
    background: var(--app-surface);
  }

  .mobile-ai-hint {
    flex: 1 1 180px;
    min-width: 0;
    color: var(--app-subtle);
    font-size: 13px;
  }

  .reading-sheet {
    padding: 20px 16px;
  }

  .note-header h1 {
    font-size: 26px;
  }

  .sheet-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 45;
    background: var(--app-scrim);
  }
}
</style>
