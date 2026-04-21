<template>
  <div class="personal-center">
    <PersonalHeader
      class="header-panel"
      :user-info="userInfo"
      :user-stats="userStats"
      :role-label="roleLabel"
      @edit-avatar="editAvatar"
      @edit-profile="editProfile"
    />

    <nav class="navigation">
      <el-tabs v-model="activeTab" class="tab-container">
        <el-tab-pane
          v-for="tab in tabs"
          :key="tab.name"
          :label="tab.label"
          :name="tab.name"
        />
      </el-tabs>
    </nav>

    <template v-if="activeTab === 'home'">
      <UserNotesPanel
        :has-notes="hasNotes"
        :notes="displayedNotes"
        :notes-loading="notesLoading"
        :search-query="searchQuery"
        @update:search-query="searchQuery = $event"
        @view-note="viewNote"
        @edit-note="editNote"
        @delete-note="deleteNote"
      />

      <aside class="sidebar">
        <UserStatsCard :user-stats="userStats" />
      </aside>
    </template>

    <div v-else class="tab-placeholder">
      <el-empty :description="tabPlaceholders[activeTab]" :image-size="120" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import PersonalHeader from '@/components/personal/PersonalHeader.vue'
import UserNotesPanel from '@/components/personal/UserNotesPanel.vue'
import UserStatsCard from '@/components/personal/UserStatsCard.vue'
import { usePersonalCenter } from '@/composables/usePersonalCenter'

const router = useRouter()

const activeTab = ref('home')
const tabs = [
  { label: '主页', name: 'home' },
  { label: '动态', name: 'activity' },
  { label: '合集与系列', name: 'collections' }
] as const

const tabPlaceholders: Record<string, string> = {
  activity: '动态内容开发中',
  collections: '合集与系列功能开发中'
}

const {
  displayedNotes,
  hasNotes,
  notesLoading,
  roleLabel,
  searchQuery,
  userInfo,
  userStats
} = usePersonalCenter()

const editProfile = () => {
  router.push('/profile/edit')
}

const editAvatar = () => {
  ElMessage.info('头像编辑功能开发中')
}

const editNote = (id: number) => {
  router.push(`/notes/${id}/edit`)
}

const deleteNote = (id: number) => {
  ElMessage.info(`删除笔记 #${id} 功能开发中`)
}

const viewNote = (id: number) => {
  router.push(`/notes/${id}`)
}
</script>

<style scoped>
.personal-center {
  --pc-ink: #18211f;
  --pc-muted: #66716d;
  --pc-line: #dbe4df;
  --pc-paper: #ffffff;
  --pc-wash: #eef5f1;
  --pc-accent: #167d68;
  --pc-accent-strong: #0f5f50;
  --pc-danger: #c44444;
  --pc-gold: #b78a2e;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  grid-template-rows: auto auto auto 1fr;
  gap: 18px;
  min-height: 100vh;
  padding: 24px;
  color: var(--pc-ink);
  background:
    linear-gradient(90deg, rgba(24, 33, 31, 0.035) 1px, transparent 1px),
    linear-gradient(180deg, rgba(24, 33, 31, 0.035) 1px, transparent 1px),
    linear-gradient(135deg, #f7faf7 0%, #edf5f1 46%, #f8fbfb 100%);
  background-size: 42px 42px, 42px 42px, auto;
}

.header-panel {
  grid-column: 1 / -1;
}

.navigation {
  grid-column: 1 / -1;
  padding: 4px 18px 0;
  background: rgba(255, 255, 255, 0.86);
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  box-shadow: 0 12px 30px rgba(24, 33, 31, 0.06);
}

.tab-container {
  width: 100%;
}

.tab-container :deep(.el-tabs__header) {
  margin: 0;
}

.tab-container :deep(.el-tabs__item) {
  height: 48px;
  color: var(--pc-muted);
  font-weight: 700;
}

.tab-container :deep(.el-tabs__item.is-active) {
  color: var(--pc-accent-strong);
}

.tab-container :deep(.el-tabs__active-bar) {
  height: 3px;
  background-color: var(--pc-accent);
  border-radius: 8px 8px 0 0;
}

.sidebar {
  grid-column: 2;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.tab-placeholder {
  grid-column: 1 / -1;
  padding: 60px 20px;
  background: var(--pc-paper);
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  text-align: center;
  box-shadow: 0 12px 30px rgba(24, 33, 31, 0.06);
}

@media (max-width: 1200px) {
  .personal-center {
    grid-template-columns: 1fr;
  }

  .sidebar {
    grid-column: 1;
  }
}

@media (max-width: 768px) {
  .personal-center {
    padding: 14px;
  }
}
</style>
