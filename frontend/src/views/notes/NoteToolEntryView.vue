<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import { listNote, searchNote } from '@/api/note'
import { useMobileViewport } from '@/composables/useMobileViewport'
import type { NoteListItem } from '@/types/note'
import {
  buildNoteAssistantRoute,
  getAssistantEntryMeta,
  resolveAssistantTab,
} from '@/utils/assistantEntry'
import { formatDisplayDate } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const { isMobile } = useMobileViewport()

const notes = ref<NoteListItem[]>([])
const loading = ref(false)
const errorMessage = ref('')
const keywordInput = ref('')
const activeKeyword = ref('')
const page = ref(1)
const pageSize = 10
const total = ref(0)

const chatTabRef = ref<HTMLButtonElement | null>(null)
const mindmapTabRef = ref<HTMLButtonElement | null>(null)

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

function switchEntryMode(targetPath: '/ai-chat' | '/mindmap') {
  if (route.path !== targetPath) {
    void router.push(targetPath)
  }
}

function handleTabKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault()
    const nextPath = assistantTab.value === 'chat' ? '/mindmap' : '/ai-chat'
    const nextRef = assistantTab.value === 'chat' ? mindmapTabRef.value : chatTabRef.value
    switchEntryMode(nextPath)
    nextRef?.focus()
    return
  }

  if (event.key === 'Home') {
    event.preventDefault()
    switchEntryMode('/ai-chat')
    chatTabRef.value?.focus()
    return
  }

  if (event.key === 'End') {
    event.preventDefault()
    switchEntryMode('/mindmap')
    mindmapTabRef.value?.focus()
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
    <section class="entry-head">
      <div class="head-copy">
        <h1>{{ entryMeta.title }}</h1>
        <p class="summary">{{ entryMeta.summary }}</p>
      </div>

      <div
        class="mode-tablist"
        role="tablist"
        aria-label="AI 助学入口模式切换"
        @keydown="handleTabKeydown"
      >
        <button
          ref="chatTabRef"
          type="button"
          role="tab"
          class="mode-tab"
          :aria-selected="assistantTab === 'chat'"
          :tabindex="assistantTab === 'chat' ? 0 : -1"
          @click="switchEntryMode('/ai-chat')"
        >
          AI 对话
        </button>
        <button
          ref="mindmapTabRef"
          type="button"
          role="tab"
          class="mode-tab"
          :aria-selected="assistantTab === 'mindmap'"
          :tabindex="assistantTab === 'mindmap' ? 0 : -1"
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
        aria-label="筛选笔记"
        :prefix-icon="Search"
        clearable
        @clear="handleClearSearch"
        @keyup.enter="handleSearch"
      />
      <el-button type="primary" class="search-submit" @click="handleSearch">搜索笔记</el-button>
    </section>

    <el-alert
      v-if="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="entry-alert"
    >
      <template #title>
        <div class="alert-row">
          <span>{{ errorMessage }}</span>
          <el-button size="small" type="primary" plain @click="loadNotes">重新加载</el-button>
        </div>
      </template>
    </el-alert>

    <section v-if="loading" class="entry-loading">
      <el-skeleton :rows="6" animated />
    </section>

    <el-empty v-else-if="!notes.length && !errorMessage" :description="entryMeta.emptyText">
      <el-button type="primary" plain @click="router.push('/courses')">前往课程广场</el-button>
    </el-empty>

    <section v-else class="entry-list">
      <RouterLink
        v-for="note in notes"
        :key="note.id"
        class="entry-card"
        :to="buildNoteAssistantRoute(note.id, assistantTab)"
      >
        <div class="entry-card-main">
          <h2>{{ note.title }}</h2>
          <div class="note-meta tabular-nums">
            <span>{{ note.courseName }}</span>
            <span>{{ note.nickname?.trim() || note.username }}</span>
            <span>{{ formatDisplayDate(note.createTime) }}</span>
            <span>浏览 {{ note.viewCount }}</span>
          </div>
        </div>

        <span class="card-cue">{{ entryMeta.actionLabel }}</span>
      </RouterLink>

      <el-pagination
        v-if="total > pageSize"
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        :pager-count="isMobile ? 5 : 7"
        :layout="isMobile ? 'prev, pager, next' : 'total, prev, pager, next'"
        class="entry-pagination tabular-nums"
        @current-change="handlePageChange"
      />
    </section>
  </main>
</template>

<style scoped>
.assistant-entry-page {
  width: min(1120px, 100%);
  margin: 0 auto;
  padding: 32px 24px 64px;
  color: var(--app-text);
}

.entry-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px 24px;
  margin-bottom: 24px;
}

.head-copy {
  min-width: 0;
}

.entry-head h1 {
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

.mode-tablist {
  display: inline-flex;
  align-items: center;
  gap: 20px;
  border-bottom: 1px solid var(--app-border);
  flex-shrink: 0;
}

.mode-tab {
  position: relative;
  min-height: 44px;
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: var(--app-muted);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: color 160ms var(--ease-out);
}

.mode-tab:hover {
  color: var(--app-heading);
}

.mode-tab[aria-selected='true'] {
  color: var(--app-brand);
}

.mode-tab[aria-selected='true']::after {
  content: '';
  position: absolute;
  inset: auto 0 -1px;
  border-block-end: 2px solid var(--app-brand);
}

.entry-toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
}

.search-input {
  flex: 1;
}

.search-input :deep(.el-input__wrapper) {
  min-height: 44px;
  border-radius: var(--radius-md);
}

.search-submit {
  min-height: 44px;
  padding: 0 20px;
}

.entry-alert,
.entry-loading {
  margin-bottom: 20px;
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.entry-loading {
  padding: 20px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface);
}

.entry-list {
  display: grid;
  gap: 12px;
}

.entry-card {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface);
  color: inherit;
  transition:
    border-color 180ms var(--ease-out),
    background-color 180ms var(--ease-out);
}

.entry-card:hover {
  border-color: var(--app-brand);
}

.entry-card-main {
  min-width: 0;
}

.entry-card h2 {
  margin: 0 0 8px;
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.35;
  overflow-wrap: break-word;
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

.card-cue {
  flex-shrink: 0;
  color: var(--app-brand);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.entry-pagination {
  justify-content: flex-end;
  margin-top: 8px;
}

@media (max-width: 767px) {
  .assistant-entry-page {
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .entry-head h1 {
    font-size: 26px;
  }

  .mode-tablist {
    width: 100%;
    gap: 0;
  }

  .mode-tab {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--touch-target-min);
  }

  .entry-toolbar {
    flex-direction: column;
  }

  .search-submit {
    width: 100%;
  }

  .alert-row :deep(.el-button) {
    min-height: var(--touch-target-min);
  }

  .entry-card {
    flex-direction: column;
    align-items: flex-start;
    padding: 16px;
  }

  .entry-pagination {
    justify-content: center;
  }
}
</style>
