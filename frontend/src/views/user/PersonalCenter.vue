<template>
  <div class="personal-center">
    <PersonalHeader
      class="header-panel"
      :user-info="userInfo"
      :user-stats="userStats"
      :role-label="roleLabel"
      @edit-avatar="editAvatar"
      @edit-profile="editProfile"
      @security-settings="goToSecuritySettings"
    />

    <nav class="navigation">
      <el-tabs v-model="activeTab" class="tab-container">
        <el-tab-pane v-for="tab in tabs" :key="tab.name" :label="tab.label" :name="tab.name" />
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

    <div v-else class="tab-placeholder">
      <el-empty :description="tabPlaceholders[activeTab]" :image-size="120" />
    </div>
  </div>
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

const tabPlaceholders: Record<string, string> = {}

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
  router.push('/user/update')
}

const goToSecuritySettings = () => {
  console.log('点击了安全设置按钮')
  router.push('/user/security')
}

const editAvatar = () => {
  ElMessage.info('头像编辑功能开发中')
}

const editNote = (id: number) => {
  router.push(`/notes/${id}/edit`)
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
  background-size:
    42px 42px,
    42px 42px,
    auto;
}

:global(html[data-theme='dark']) .personal-center {
  --pc-ink: var(--app-heading);
  --pc-muted: var(--app-muted);
  --pc-line: var(--app-border);
  --pc-paper: var(--app-surface);
  --pc-wash: var(--app-surface-soft);
  --pc-accent: var(--app-accent);
  --pc-accent-strong: var(--app-accent-strong);
  --pc-danger: var(--app-danger);
  --pc-gold: #ffd60a;
  background:
    radial-gradient(circle at 12% -10%, rgba(100, 210, 255, 0.16), transparent 30%),
    radial-gradient(circle at 92% 4%, rgba(94, 92, 230, 0.12), transparent 26%),
    linear-gradient(180deg, #2c2c2e 0%, var(--app-bg) 28%, #111113 100%);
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

:global(html[data-theme='dark']) .navigation {
  background: rgba(44, 44, 46, 0.72);
  box-shadow:
    0 20px 52px rgba(0, 0, 0, 0.32),
    0 1px 0 rgba(255, 255, 255, 0.06) inset;
  backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
  -webkit-backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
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

:global(html[data-theme='dark']) .tab-placeholder {
  box-shadow:
    0 22px 58px rgba(0, 0, 0, 0.34),
    0 1px 0 rgba(255, 255, 255, 0.06) inset;
  backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
  -webkit-backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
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
