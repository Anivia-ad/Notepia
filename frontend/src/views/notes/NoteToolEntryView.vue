<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import { listNote, searchNote } from '@/api/note'
import type { NoteListItem } from '@/types/note'
import {
  buildNoteAssistantRoute,
  getAssistantEntryMeta,
  resolveAssistantTab,
} from '@/utils/assistantEntry'
import { formatDisplayDate } from '@/utils/format'

const route = useRoute()
const router = useRouter()

const notes = ref<NoteListItem[]>([])
const loading = ref(false)
const errorMessage = ref('')
const keywordInput = ref('')
const activeKeyword = ref('')
const page = ref(1)
const pageSize = 10
const total = ref(0)

const assistantTab = computed(() => resolveAssistantTab(route.meta.assistantTab))
const entryMeta = computed(() => getAssistantEntryMeta(assistantTab.value))

async function loadNotes() {
  loading.value = true
  errorMessage.value = ''

  try {
    const trimmedKeyword = activeKeyword.value.trim()
    const result = trimmedKeyword
      ? await searchNote({
          keyword: trimmedKeyword,
          page: page.value,
          pageSize,
        })
      : await listNote({
          page: page.value,
          pageSize,
        })

    notes.value = result.rows
    total.value = result.total
  } catch (error) {
    notes.value = []
    total.value = 0
    errorMessage.value = error instanceof Error ? error.message : '笔记列表加载失败'
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  activeKeyword.value = keywordInput.value.trim()
  page.value = 1
  void loadNotes()
}

function handleClearSearch() {
  keywordInput.value = ''
  activeKeyword.value = ''
  page.value = 1
  void loadNotes()
}

function handlePageChange(nextPage: number) {
  page.value = nextPage
  void loadNotes()
}

function openNoteWithAssistant(noteId: number) {
  void router.push(buildNoteAssistantRoute(noteId, assistantTab.value))
}

function switchEntryMode(targetPath: '/ai-chat' | '/mindmap') {
  if (route.path !== targetPath) {
    void router.push(targetPath)
  }
}

watch(
  () => route.path,
  () => {
    void loadNotes()
  },
  { immediate: true },
)
</script>

<template>
  <main class="assistant-entry-page">
    <section class="entry-hero">
      <div class="hero-copy">
        <p class="eyebrow">{{ entryMeta.eyebrow }}</p>
        <h1>{{ entryMeta.title }}</h1>
        <p class="summary">{{ entryMeta.summary }}</p>
      </div>

      <div class="mode-switch" role="tablist" aria-label="AI 助学入口模式切换">
        <button
          type="button"
          class="mode-pill"
          :class="{ active: assistantTab === 'chat' }"
          @click="switchEntryMode('/ai-chat')"
        >
          AI 对话
        </button>
        <button
          type="button"
          class="mode-pill"
          :class="{ active: assistantTab === 'mindmap' }"
          @click="switchEntryMode('/mindmap')"
        >
          思维导图
        </button>
      </div>
    </section>

    <section class="entry-toolbar">
      <el-input
        v-model="keywordInput"
        class="search-input"
        placeholder="按笔记标题或正文关键词筛选..."
        :prefix-icon="Search"
        clearable
        @clear="handleClearSearch"
        @keyup.enter="handleSearch"
      />
      <button type="button" class="terracotta-btn" @click="handleSearch">搜索笔记</button>
    </section>

    <el-alert
      v-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="entry-alert"
    />

    <section v-if="loading" class="entry-loading">
      <el-skeleton :rows="6" animated />
    </section>

    <el-empty v-else-if="!notes.length && !errorMessage" :description="entryMeta.emptyText">
      <button type="button" class="sand-btn" @click="router.push('/courses')">前往课程广场</button>
    </el-empty>

    <section v-else class="entry-list">
      <article
        v-for="note in notes"
        :key="note.id"
        class="entry-card"
        tabindex="0"
        @click="openNoteWithAssistant(note.id)"
        @keyup.enter="openNoteWithAssistant(note.id)"
      >
        <div class="entry-card-main">
          <p class="note-course">{{ note.courseName }}</p>
          <h2>{{ note.title }}</h2>
          <div class="note-meta">
            <span>{{ note.nickname?.trim() || note.username }}</span>
            <span>{{ formatDisplayDate(note.createTime) }}</span>
            <span>浏览 {{ note.viewCount }}</span>
          </div>
        </div>

        <button
          type="button"
          class="terracotta-btn card-cta"
          @click.stop="openNoteWithAssistant(note.id)"
        >
          {{ entryMeta.actionLabel }}
        </button>
      </article>

      <el-pagination
        v-if="total > pageSize"
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="total, prev, pager, next"
        class="entry-pagination"
        @current-change="handlePageChange"
      />
    </section>
  </main>
</template>

<style scoped>
.assistant-entry-page {
  --entry-parchment: #f5f4ed;
  --entry-ivory: #faf9f5;
  --entry-sand: #e8e6dc;
  --entry-ink: #141413;
  --entry-charcoal: #4d4c48;
  --entry-olive: #5e5d59;
  --entry-stone: #87867f;
  --entry-border: #f0eee6;
  --entry-border-warm: #e8e6dc;
  --entry-ring: #d1cfc5;
  --entry-terracotta: #c96442;
  --entry-terracotta-strong: #b45334;
  min-height: calc(100vh - 68px);
  width: 100%;
  padding: 32px 20px 64px;
  background: var(--entry-parchment);
  color: var(--entry-ink);
}

.entry-hero,
.entry-toolbar,
.entry-alert,
.entry-loading,
.entry-list {
  width: min(980px, 100%);
  margin-left: auto;
  margin-right: auto;
}

.entry-hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  padding: 28px;
  border: 1px solid var(--entry-border);
  border-radius: 16px;
  background: var(--entry-ivory);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.05);
}

.eyebrow {
  margin: 0 0 8px;
  color: var(--entry-terracotta);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.2px;
}

.entry-hero h1 {
  margin: 0;
  font-family: Georgia, 'Noto Serif SC', serif;
  font-size: 32px;
  font-weight: 500;
  line-height: 1.22;
  color: var(--entry-ink);
}

.summary {
  margin: 12px 0 0;
  max-width: 620px;
  color: var(--entry-olive);
  font-size: 15px;
  line-height: 1.6;
}

.mode-switch {
  display: inline-flex;
  flex-shrink: 0;
  gap: 6px;
  padding: 5px;
  border-radius: 12px;
  background: var(--entry-sand);
}

.mode-pill {
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--entry-charcoal);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.mode-pill.active {
  background: var(--entry-ivory);
  color: var(--entry-ink);
  box-shadow: 0 0 0 1px var(--entry-ring);
}

.entry-toolbar {
  display: flex;
  gap: 12px;
  margin-top: 20px;
  margin-bottom: 20px;
}

.search-input {
  flex: 1;
}

.search-input :deep(.el-input__wrapper) {
  min-height: 44px;
  border-radius: 12px;
  background: var(--entry-ivory);
  box-shadow: 0 0 0 1px var(--entry-border-warm) inset;
}

.terracotta-btn,
.sand-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: 10px;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.terracotta-btn {
  background: var(--entry-terracotta);
  color: var(--entry-ivory);
  box-shadow: 0 0 0 1px var(--entry-terracotta);
}

.terracotta-btn:hover {
  background: var(--entry-terracotta-strong);
}

.sand-btn {
  background: var(--entry-sand);
  color: var(--entry-charcoal);
  box-shadow: 0 0 0 1px var(--entry-ring);
}

.entry-alert,
.entry-loading {
  margin-top: 12px;
}

.entry-loading {
  padding: 24px;
  border: 1px solid var(--entry-border);
  border-radius: 12px;
  background: var(--entry-ivory);
}

.entry-list {
  display: grid;
  gap: 14px;
}

.entry-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 20px 22px;
  border: 1px solid var(--entry-border);
  border-radius: 12px;
  background: var(--entry-ivory);
  box-shadow: 0 0 0 1px var(--entry-border-warm);
  cursor: pointer;
  transition: box-shadow 0.16s ease, transform 0.16s ease;
}

.entry-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 0 0 1px var(--entry-terracotta);
}

.entry-card-main {
  min-width: 0;
}

.note-course {
  margin: 0 0 6px;
  color: var(--entry-terracotta);
  font-size: 13px;
  font-weight: 600;
}

.entry-card h2 {
  margin: 0 0 10px;
  font-family: Georgia, 'Noto Serif SC', serif;
  font-size: 20px;
  font-weight: 500;
  line-height: 1.35;
  color: var(--entry-ink);
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  color: var(--entry-stone);
  font-size: 13px;
}

.card-cta {
  flex-shrink: 0;
}

.entry-pagination {
  justify-content: flex-end;
  margin-top: 10px;
}

:global(html[data-theme='dark']) .assistant-entry-page {
  --entry-parchment: #141413;
  --entry-ivory: #30302e;
  --entry-sand: #242422;
  --entry-ink: #faf9f5;
  --entry-charcoal: #e8e6dc;
  --entry-olive: #b0aea5;
  --entry-stone: #b0aea5;
  --entry-border: #3d3d3a;
  --entry-border-warm: #3d3d3a;
  --entry-ring: #5e5d59;
}

@media (max-width: 640px) {
  .assistant-entry-page {
    padding: 18px 14px 48px;
  }

  .entry-hero {
    flex-direction: column;
    align-items: stretch;
    padding: 20px 18px;
  }

  .entry-hero h1 {
    font-size: 24px;
  }

  .mode-switch {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .entry-toolbar {
    flex-direction: column;
  }

  .entry-card {
    flex-direction: column;
    align-items: stretch;
    padding: 18px;
  }

  .card-cta {
    width: 100%;
  }

  .entry-pagination {
    justify-content: flex-start;
  }
}
</style>
