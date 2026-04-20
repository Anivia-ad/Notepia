<template>
  <div class="personal-center">
    <header class="user-header">
      <div class="user-info">
        <div class="avatar-container">
          <el-avatar :size="100" :src="userInfo.avatar" />
          <el-button size="small" class="edit-avatar">编辑头像</el-button>
        </div>
        <div class="user-details">
          <p class="profile-kicker">个人中心</p>
          <h1 class="nickname">{{ userInfo.username }}</h1>
          <p class="profile-email">{{ userInfo.email || '邮箱暂未设置' }}</p>
          <div class="profile-stats">
            <span>{{ roleLabel }}</span>
            <span>笔记 {{ userStats.totalNotes }}</span>
            <span>阅读 {{ formatNumber(userStats.totalViews) }}</span>
          </div>
        </div>
      </div>
      <div class="header-actions">
        <el-button icon="Bell" @click="openNotifications">消息</el-button>
        <el-button icon="Setting" @click="openSettings">设置</el-button>
        <el-button type="primary" icon="Plus" @click="publishNote" class="publish-btn">
          发布新笔记
        </el-button>
      </div>
    </header>

    <nav class="navigation">
      <el-tabs v-model="activeTab" class="tab-container">
        <el-tab-pane label="主页" name="home"></el-tab-pane>
        <el-tab-pane label="动态" name="activity"></el-tab-pane>
        <el-tab-pane label="合集与系列" name="collections"></el-tab-pane>
      </el-tabs>
    </nav>

    <div class="filter-bar" v-show="activeTab === 'home'">
      <div>
        <p class="section-eyebrow">我的笔记</p>
        <h2>最近整理</h2>
      </div>
      <el-input
        v-model="searchQuery"
        placeholder="按标题搜索"
        prefix-icon="Search"
        class="search-box"
        clearable
      />
    </div>

    <main class="content-main" v-show="activeTab === 'home'">
      <div v-if="notesLoading" class="loading-container">
        <el-skeleton :rows="5" animated />
      </div>
      <el-empty v-else-if="displayedNotes.length === 0" description="还没有匹配的笔记" :image-size="120" />
      <div v-else class="notes-grid">
        <el-card
          v-for="note in displayedNotes"
          :key="note.id"
          class="note-card"
          shadow="never"
          @click="viewNote(note.id)"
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
              {{ formatDate(note.createTime) }}
            </div>
          </div>

          <div class="note-actions">
            <el-button size="small" @click.stop="editNote(note.id)">编辑</el-button>
            <el-button size="small" type="danger" plain @click.stop="deleteNote(note.id)">删除</el-button>
          </div>
        </el-card>
      </div>
    </main>

    <aside class="sidebar" v-show="activeTab === 'home'">
      <el-card class="data-overview" shadow="never">
        <template #header>
          <div class="card-header">
            <el-icon><TrendCharts /></el-icon>
            <span>数据概览</span>
          </div>
        </template>
        <div class="overview-stats">
          <div class="stat-item">
            <div class="stat-value">{{ userStats.totalNotes }}</div>
            <div class="stat-label">总发布笔记</div>
          </div>
          <div class="stat-item">
            <div class="stat-value">{{ formatNumber(userStats.totalViews) }}</div>
            <div class="stat-label">总阅读量</div>
          </div>
          <div class="stat-item">
            <div class="stat-value">{{ formatNumber(userStats.totalCollections) }}</div>
            <div class="stat-label">总收藏量</div>
          </div>
        </div>
        <p class="overview-note">保持更新节奏，让课程复盘更容易被再次检索。</p>
      </el-card>
    </aside>

    <div class="tab-placeholder" v-show="activeTab === 'activity'">
      <el-empty description="动态内容开发中" :image-size="120" />
    </div>

    <div class="tab-placeholder" v-show="activeTab === 'collections'">
      <el-empty description="合集与系列功能开发中" :image-size="120" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getUserProfile, getUserStats, getUserNotes } from '@/api/user'
import type { UserProfile, UserStats } from '@/types/user'

const router = useRouter()

interface UserNote {
  id: number
  title: string
  createTime: string | Date
}

const userInfo = ref<UserProfile>({
  userId: 0,
  username: '',
  email: '',
  avatar: '',
  role: 0
})

const userStats = ref<UserStats>({
  totalNotes: 0,
  totalViews: 0,
  totalCollections: 0
})

// ==================== 笔记数据 ====================
const notes = ref<UserNote[]>([])
const notesLoading = ref(false)

const fetchUserNotes = async () => {
  notesLoading.value = true
  try {
    const data = await getUserNotes()
    notes.value = (data || []).map(note => ({
      id: note.id,
      title: note.title,
      createTime: note.createTime ? new Date(note.createTime) : new Date()
    }))
  } catch (error) {
    ElMessage.error('笔记加载失败')
    console.error('获取用户笔记失败:', error)
  } finally {
    notesLoading.value = false
  }
}

const searchQuery = ref('')

const displayedNotes = computed(() => {
  let result = [...notes.value]

  if (searchQuery.value.trim()) {
    const keyword = searchQuery.value.trim().toLowerCase()
    result = result.filter(note => 
      note.title.toLowerCase().includes(keyword)
    )
  }
  
  return result
})

const activeTab = ref('home')

const roleLabel = computed(() => userInfo.value.role === 1 ? '管理员' : '学生')

async function loadUserProfile() {
  try {
    const profile = await getUserProfile()
    userInfo.value = profile
  } catch (error) {
    const msg = error instanceof Error ? error.message : '用户信息加载失败'
    ElMessage.error(msg)
  }
}

async function loadUserStats() {
  try {
    const stats = await getUserStats()
    userStats.value = stats
  } catch (error) {
    console.error('用户统计数据加载失败:', error)
  }
}

onMounted(() => {
  loadUserProfile()
  loadUserStats()
  fetchUserNotes()
})

const formatNumber = (num: number): string => {
  if (num >= 10000) {
    return `${(num / 10000).toFixed(1)}万`
  }
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}k`
  }
  return num.toString()
}

const formatDate = (date: Date | string): string => {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}

const openNotifications = () => {
  console.log('打开消息通知')
}

const openSettings = () => {
  console.log('打开账号设置')
}

const publishNote = () => {
  router.push('/note/publish')
}

const editNote = (id: number) => {
  router.push(`/notes/${id}/edit`)
}

const deleteNote = (id: number) => {
  console.log(`删除笔记 ${id}`)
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

.user-header {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 24px;
  min-height: 210px;
  padding: 28px;
  overflow: hidden;
  color: var(--pc-ink);
  background:
    linear-gradient(112deg, rgba(255, 255, 255, 0.94) 0%, rgba(238, 245, 241, 0.96) 58%, rgba(246, 239, 220, 0.88) 100%);
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  box-shadow: 0 22px 50px rgba(24, 33, 31, 0.09);
}

.user-info {
  display: flex;
  align-items: center;
  gap: 24px;
  min-width: 0;
}

.avatar-container {
  position: relative;
  flex: 0 0 auto;
}

.avatar-container :deep(.el-avatar) {
  border: 4px solid #fff;
  box-shadow: 0 14px 34px rgba(24, 33, 31, 0.18);
}

.edit-avatar {
  position: absolute;
  right: -8px;
  bottom: -8px;
  min-height: 28px;
  padding: 5px 10px;
  color: var(--pc-accent-strong);
  background: #ffffff;
  border-color: rgba(22, 125, 104, 0.24);
  border-radius: 8px;
  box-shadow: 0 8px 20px rgba(24, 33, 31, 0.12);
}

.user-details {
  min-width: 0;
}

.profile-kicker {
  margin: 0 0 8px;
  color: var(--pc-accent-strong);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0;
}

.user-details .nickname {
  margin: 0;
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 38px;
  font-weight: 700;
  line-height: 1.08;
  overflow-wrap: anywhere;
}

.user-details .profile-email {
  max-width: 620px;
  margin: 12px 0 0;
  color: var(--pc-muted);
  font-size: 15px;
  line-height: 1.8;
}

.profile-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
}

.profile-stats span {
  min-height: 30px;
  padding: 6px 12px;
  color: var(--pc-ink);
  font-size: 13px;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(22, 125, 104, 0.14);
  border-radius: 8px;
}

.header-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
}

.header-actions :deep(.el-button) {
  border-radius: 8px;
}

.publish-btn {
  --el-button-bg-color: var(--pc-accent);
  --el-button-border-color: var(--pc-accent);
  --el-button-hover-bg-color: var(--pc-accent-strong);
  --el-button-hover-border-color: var(--pc-accent-strong);
  box-shadow: 0 10px 22px rgba(22, 125, 104, 0.22);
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

.sidebar {
  grid-column: 2;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.data-overview {
  position: sticky;
  top: 18px;
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  box-shadow: 0 12px 30px rgba(24, 33, 31, 0.06);
}

.data-overview :deep(.el-card__header) {
  padding: 16px 18px;
  color: var(--pc-accent-strong);
  font-weight: 800;
  border-bottom-color: var(--pc-line);
}

.data-overview :deep(.el-card__body) {
  padding: 18px;
}

.data-overview .overview-stats {
  display: grid;
  gap: 10px;
}

.stat-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  min-height: 54px;
  padding: 10px 12px;
  background: var(--pc-wash);
  border-radius: 8px;
}

.stat-value {
  color: var(--pc-accent-strong);
  font-size: 24px;
  font-weight: 900;
  line-height: 1;
}

.stat-label {
  font-size: 12px;
  color: var(--pc-muted);
}

.overview-note {
  margin: 14px 0 0;
  color: var(--pc-muted);
  font-size: 13px;
  line-height: 1.7;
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

  .data-overview {
    position: static;
  }
  
  .notes-grid {
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  }
}

@media (max-width: 768px) {
  .personal-center {
    padding: 14px;
  }

  .user-header {
    flex-direction: column;
    align-items: stretch;
    min-height: auto;
    padding: 20px;
  }

  .user-info {
    flex-direction: column;
    align-items: flex-start;
  }
  
  .header-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .filter-bar {
    align-items: stretch;
    flex-direction: column;
  }
  
  .search-box {
    width: 100%;
  }

  .profile-stats {
    width: 100%;
  }
  
  .notes-grid {
    grid-template-columns: 1fr;
  }
}
</style>
