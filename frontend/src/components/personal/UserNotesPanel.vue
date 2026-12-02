<template>
  <div class="notes-panel">
    <div class="filter-bar">
      <h2>最近整理</h2>
      <el-input
        :model-value="searchQuery"
        placeholder="按标题搜索"
        aria-label="按标题搜索我的笔记"
        :prefix-icon="Search"
        class="search-box"
        clearable
        @update:model-value="handleSearchQueryUpdate"
      />
    </div>

    <div class="content-main">
      <div v-if="notesLoading" class="loading-container">
        <el-skeleton :rows="5" animated />
      </div>
      <el-empty
        v-else-if="notes.length === 0"
        :description="hasNotes ? '还没有匹配的笔记' : '你还没有发布笔记'"
        :image-size="112"
      />
      <div v-else class="notes-grid">
        <article
          v-for="note in notes"
          :key="note.id"
          class="note-card"
          @click="$emit('view-note', note.id)"
        >
          <RouterLink
            class="note-title-link"
            :to="`/notes/${note.id}`"
            @click.stop
          >
            <h3 class="note-title">{{ note.title }}</h3>
          </RouterLink>

          <div class="note-meta tabular-nums">
            <span>{{ formatDisplayDate(note.createTime) }}</span>
            <span aria-hidden="true">·</span>
            <span>{{ note.courseName }}</span>
          </div>

          <div class="note-actions">
            <el-button size="small" @click.stop="$emit('edit-note', note.id)">编辑</el-button>
            <el-button size="small" type="danger" plain @click.stop="$emit('delete-note', note.id)">
              删除
            </el-button>
          </div>
        </article>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import type { NoteListItem } from '@/types/note'
import { formatDisplayDate } from '@/utils/format'

defineProps<{
  hasNotes: boolean
  notes: NoteListItem[]
  notesLoading: boolean
  searchQuery: string
}>()

const emit = defineEmits<{
  'delete-note': [id: number]
  'edit-note': [id: number]
  'update:searchQuery': [value: string]
  'view-note': [id: number]
}>()

function handleSearchQueryUpdate(value: string | undefined) {
  emit('update:searchQuery', value ?? '')
}
</script>

<style scoped>
.notes-panel {
  display: contents;
}

.filter-bar {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.filter-bar h2 {
  margin: 0;
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
}

.search-box {
  width: min(320px, 100%);
}

.search-box :deep(.el-input__wrapper) {
  min-height: 40px;
  border-radius: var(--radius-md);
}

.content-main {
  grid-column: 1;
  min-width: 0;
}

.loading-container {
  padding: 20px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
}

.notes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.note-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 152px;
  padding: 16px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface);
  cursor: pointer;
  transition:
    border-color 180ms var(--ease-out),
    transform 180ms var(--ease-out);
}

.note-card:hover {
  border-color: var(--app-brand);
}

@media (prefers-reduced-motion: no-preference) {
  .note-card:hover {
    transform: translateY(-1px);
  }
}

.note-title-link {
  color: inherit;
}

.note-title {
  margin: 0;
  color: var(--app-heading);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.45;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.note-card:hover .note-title {
  color: var(--app-brand);
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin: 10px 0 14px;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

.note-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.note-actions :deep(.el-button) {
  border-radius: var(--radius-sm);
}

@media (max-width: 767px) {
  .filter-bar {
    align-items: stretch;
    flex-direction: column;
  }

  .search-box {
    width: 100%;
  }

  .search-box :deep(.el-input__wrapper) {
    min-height: var(--touch-target-min);
  }

  .notes-grid {
    grid-template-columns: 1fr;
  }

  .note-actions :deep(.el-button) {
    flex: 1;
    min-width: 64px;
    min-height: var(--touch-target-min);
    margin-left: 0;
  }
}
</style>
