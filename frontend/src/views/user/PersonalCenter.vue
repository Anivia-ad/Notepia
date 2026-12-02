<template>
  <main class="personal-center">
    <PersonalHeader
      class="header-panel"
      :user-info="userInfo"
      :user-stats="userStats"
      :role-label="roleLabel"
      @edit-profile="editProfile"
      @security-settings="goToSecuritySettings"
    />

    <div class="navigation">
      <el-tabs v-model="activeTab" class="tab-container">
        <el-tab-pane v-for="tab in tabs" :key="tab.name" :label="tab.label" :name="tab.name" />
      </el-tabs>
    </div>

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

    <UserCourseShareChart
      v-else-if="activeTab === 'detailData'"
      :notes="notes"
      :loading="notesLoading"
    />

    <template v-else-if="activeTab === 'collections'">
      <UserCollectionsPanel />

      <aside class="sidebar">
        <UserStatsCard :user-stats="userStats" />
      </aside>
    </template>
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import PersonalHeader from '@/components/personal/PersonalHeader.vue'
import UserNotesPanel from '@/components/personal/UserNotesPanel.vue'
import UserStatsCard from '@/components/personal/UserStatsCard.vue'
import UserCourseShareChart from '@/components/personal/UserCourseShareChart.vue'
import UserCollectionsPanel from '@/components/personal/UserCollectionsPanel.vue'
import { usePersonalCenter } from '@/composables/usePersonalCenter'
import { deleteNote as deleteNoteApi } from '@/api/note'

const router = useRouter()

const activeTab = ref('home')
const tabs = [
  { label: '主页', name: 'home' },
  { label: '详细数据', name: 'detailData' },
  { label: '合集与系列', name: 'collections' },
] as const

const {
  displayedNotes,
  hasNotes,
  notes,
  notesLoading,
  removeUserNote,
  refreshUserNotes,
  roleLabel,
  searchQuery,
  userInfo,
  userStats,
} = usePersonalCenter()

const editProfile = () => {
  void router.push('/user/update')
}

const goToSecuritySettings = () => {
  void router.push('/user/security')
}

const editNote = (id: number) => {
  void router.push(`/notes/${id}/edit`)
}

const deleteNote = async (id: number) => {
  try {
    await ElMessageBox.confirm('确定要删除这篇笔记吗？删除后无法恢复。', '确认删除', {
      confirmButtonText: '确定删除',
      cancelButtonText: '取消',
      type: 'warning',
    })

    await deleteNoteApi(id)
    removeUserNote(id)
    ElMessage.success('笔记删除成功')
    await refreshUserNotes()
  } catch (error) {
    if (error !== 'cancel') {
      const msg = error instanceof Error ? error.message : '删除失败，请重试'
      ElMessage.error(msg)
    }
  }
}

const viewNote = (id: number) => {
  void router.push(`/notes/${id}`)
}
</script>

<style scoped>
.personal-center {
  width: min(1120px, 100%);
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  align-items: start;
  gap: 20px;
  padding: 32px 24px 64px;
  color: var(--app-text);
}

.header-panel {
  grid-column: 1 / -1;
}

.navigation {
  grid-column: 1 / -1;
  min-width: 0;
  overflow: hidden;
  padding: 0 20px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
}

.tab-container {
  width: 100%;
}

.tab-container :deep(.el-tabs__header) {
  margin: 0;
}

.tab-container :deep(.el-tabs__nav-wrap::after) {
  display: none;
}

.tab-container :deep(.el-tabs__item) {
  height: 46px;
  color: var(--app-muted);
  font-size: 15px;
  font-weight: 600;
}

.tab-container :deep(.el-tabs__item.is-active) {
  color: var(--app-brand);
}

.tab-container :deep(.el-tabs__active-bar) {
  height: 2px;
  background-color: var(--app-brand);
}

.sidebar {
  grid-column: 2;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

@media (max-width: 1120px) {
  .personal-center {
    grid-template-columns: 1fr;
  }

  .sidebar {
    grid-column: 1;
  }
}

@media (max-width: 767px) {
  .personal-center {
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
    gap: 16px;
  }

  .navigation {
    padding: 0 12px;
  }

  .tab-container :deep(.el-tabs__nav-scroll) {
    overflow-x: auto;
  }
}
</style>
