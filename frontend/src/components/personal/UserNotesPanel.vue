<template>
  <div class="notes-panel">
    <div class="filter-bar">
      <div>
        <p class="section-eyebrow">我的笔记</p>
        <h2>最近整理</h2>
      </div>
      <el-input
        :model-value="searchQuery"
        placeholder="按标题搜索"
        :prefix-icon="Search"
        class="search-box"
        clearable
        @update:model-value="handleSearchQueryUpdate"
      />
    </div>

    <main class="content-main">
      <div v-if="notesLoading" class="loading-container">
        <el-skeleton :rows="5" animated />
      </div>
      <el-empty
        v-else-if="notes.length === 0"
        :description="hasNotes ? '还没有匹配的笔记' : '你还没有发布笔记'"
        :image-size="120"
      />
      <div v-else class="notes-grid">
        <el-card
          v-for="note in notes"
          :key="note.id"
          class="note-card"
          shadow="never"
          @click="$emit('view-note', note.id)"
        >
          <template #header>
            <div class="card-header">
              <h3 class="note-title">{{ note.title }}</h3>
              <span class="note-index">#{{ note.id }}</span>
            </div>
          </template>

          <div class="note-meta">
            <div class="publish-time">
              <el-icon><Clock /></el-icon>
              {{ formatDisplayDate(note.createTime) }}
            </div>
          </div>

          <div class="note-actions">
            <el-button size="small" @click.stop="$emit('edit-note', note.id)">编辑</el-button>
            <el-button size="small" type="danger" plain @click.stop="$emit('delete-note', note.id)"
              >删除</el-button
            >
          </div>
        </el-card>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { Clock, Search } from '@element-plus/icons-vue'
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
  align-items: end;
  justify-content: space-between;
  gap: 18px;
  padding: 6px 2px;
}

.section-eyebrow {
  margin: 0 0 4px;
  color: var(--pc-accent-strong);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0;
}

.filter-bar h2 {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
}

.search-box {
  width: min(360px, 100%);
}

.search-box :deep(.el-input__wrapper) {
  min-height: 42px;
  border-radius: 8px;
  box-shadow: 0 0 0 1px var(--pc-line) inset;
}

.content-main {
  grid-column: 1;
  min-width: 0;
}

.loading-container {
  padding: 20px;
  background: var(--pc-paper);
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  box-shadow: 0 12px 30px rgba(24, 33, 31, 0.06);
}

.notes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.note-card {
  min-height: 170px;
  cursor: pointer;
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  transition:
    transform 0.18s ease,
    border-color 0.18s ease,
    box-shadow 0.18s ease;
}

.note-card :deep(.el-card__header) {
  padding: 16px 16px 10px;
  border-bottom: 0;
}

.note-card :deep(.el-card__body) {
  padding: 0 16px 16px;
}

.note-card:hover {
  transform: translateY(-3px);
  border-color: rgba(22, 125, 104, 0.32);
  box-shadow: 0 18px 36px rgba(24, 33, 31, 0.1);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.note-title {
  margin: 0;
  color: var(--pc-ink);
  font-size: 17px;
  font-weight: 800;
  line-height: 1.45;
  flex: 1;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.note-index {
  flex: 0 0 auto;
  padding: 3px 7px;
  color: var(--pc-gold);
  font-size: 12px;
  font-weight: 800;
  background: rgba(183, 138, 46, 0.1);
  border: 1px solid rgba(183, 138, 46, 0.2);
  border-radius: 8px;
}

.note-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  margin: 12px 0 14px;
  color: var(--pc-muted);
  font-size: 13px;
}

.note-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.note-actions :deep(.el-button) {
  border-radius: 8px;
}

@media (max-width: 768px) {
  .filter-bar {
    align-items: stretch;
    flex-direction: column;
  }

  .search-box {
    width: 100%;
  }

  .notes-grid {
    grid-template-columns: 1fr;
  }
}
</style>
