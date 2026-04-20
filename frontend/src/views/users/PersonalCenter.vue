<template>
  <div class="personal-center">
    <!-- 用户信息区 -->
    <header class="user-header">
      <div class="user-info">
        <div class="avatar-container">
          <el-avatar :size="100" :src="userInfo.avatar" />
          <el-button type="primary" size="small" class="edit-avatar">编辑头像</el-button>
        </div>
        <div class="user-details">
          <h1 class="nickname">{{ userInfo.username }}</h1>
          <p class="signature">{{ userInfo.signature }}</p>
          <div class="stats">
            <span class="stat-item">粉丝 {{ formatNumber(userInfo.followers) }}</span>
            <span class="stat-separator">·</span>
            <span class="stat-item">关注 {{ userInfo.following }}</span>
          </div>
        </div>
      </div>
      <div class="header-actions">
        <el-button icon="Bell" @click="openNotifications">消息通知</el-button>
        <el-button icon="Setting" @click="openSettings">账号设置</el-button>
        <el-button type="success" icon="Plus" @click="publishNote" class="publish-btn">
          发布新笔记
        </el-button>
      </div>
    </header>

    <!-- 功能导航栏 -->
    <nav class="navigation">
      <el-tabs v-model="activeTab" class="tab-container">
        <el-tab-pane label="主页" name="home"></el-tab-pane>
        <el-tab-pane label="动态" name="activity"></el-tab-pane>
        <el-tab-pane label="合集与系列" name="collections"></el-tab-pane>
      </el-tabs>
    </nav>

    <!-- 筛选栏 (仅主页显示) -->
    <div class="filter-bar" v-show="activeTab === 'home'">
      <el-input 
        v-model="searchQuery" 
        placeholder="搜索笔记" 
        prefix-icon="Search"
        class="search-box"
      />
    </div>

    <!-- 笔记列表 (仅主页显示) -->
    <main class="content-main" v-show="activeTab === 'home'">
      <!-- 加载状态 -->
      <div v-if="notesLoading" class="loading-container">
        <el-skeleton :rows="5" animated />
      </div>
      <!-- 笔记网格 -->
      <div v-else class="notes-grid">
        <el-card 
          v-for="note in displayedNotes" 
          :key="note.id" 
          class="note-card"
          shadow="hover"
        >
          <template #header>
            <div class="card-header">
              <h3 class="note-title">{{ note.title }}</h3>
            </div>
          </template>
          
          <div class="note-meta">
            <div class="publish-time">
              <el-icon><Clock /></el-icon>
              {{ formatDate(note.publishTime) }}
            </div>
          </div>
          
          <div class="note-actions">
            <el-button size="small" @click="editNote(note.id)">编辑</el-button>
            <el-button size="small" type="danger" @click="deleteNote(note.id)">删除</el-button>
          </div>
        </el-card>
      </div>
    </main>

    <!-- 右侧边栏 (仅主页显示) -->
    <aside class="sidebar" v-show="activeTab === 'home'">
      <!-- 数据概览 -->
      <el-card class="data-overview">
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
        </div>
      </el-card>
    </aside>

    <!-- 动态占位区域 -->
    <div class="tab-placeholder" v-show="activeTab === 'activity'">
      <el-empty description="动态内容开发中，敬请期待~" :image-size="120" />
    </div>

    <!-- 合集与系列占位区域 -->
    <div class="tab-placeholder" v-show="activeTab === 'collections'">
      <el-empty description="合集与系列功能开发中，即将上线..." :image-size="120" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import axios from 'axios'
import { getUserProfile, getUserStats } from '@/api/user'
import type { UserProfile, UserStats } from '@/types/user'

const router = useRouter()

// ==================== 类型定义 ====================
/** 用户笔记数据结构（与后端约定） */
interface UserNote {
  id: number
  title: string
  publishTime: string | Date
}

// ==================== 用户相关 ====================
const userInfo = ref<UserProfile>({
  userId: 0,
  username: '',
  signature: '',
  avatar: '',
  followers: 0,
  following: 0
})

const userStats = ref<UserStats>({
  totalNotes: 0,
  totalViews: 0,
  totalCollections: 0
})

// ==================== 笔记数据 ====================
const notes = ref<UserNote[]>([])
const notesLoading = ref(false)

// 加载用户笔记列表
const fetchUserNotes = async () => {
  notesLoading.value = true
  try {
    const response = await axios.get<{ code: number; message: string; data: UserNote[] }>('/api/user/notes')
    const { code, message, data } = response.data
    
    if (code === 1) {
      // 将 publishTime 字符串转为 Date 对象
      notes.value = (data || []).map(note => ({
        id: note.id,
        title: note.title,
        publishTime: note.publishTime ? new Date(note.publishTime) : new Date()
      }))
    } else {
      ElMessage.error(message || '笔记加载失败')
    }
  } catch (error) {
    ElMessage.error('网络错误，请稍后重试')
    console.error('获取用户笔记失败:', error)
  } finally {
    notesLoading.value = false
  }
}

// ==================== 筛选与搜索 ====================
const searchQuery = ref('')

// 计算显示的笔记（搜索过滤）
const displayedNotes = computed(() => {
  let result = [...notes.value]
  
  // 搜索过滤（基于标题）
  if (searchQuery.value.trim()) {
    const keyword = searchQuery.value.trim().toLowerCase()
    result = result.filter(note => 
      note.title.toLowerCase().includes(keyword)
    )
  }
  
  return result
})

// ==================== 导航 ====================
const activeTab = ref('home')

// 热门笔记（基于已加载笔记）
const popularNotes = computed(() => {
  return []
})

// 最新评论（静态占位，后续可接入API）
const recentComments = ref([
  {
    id: 1,
    content: '这份算法笔记太实用了，感谢分享！',
    author: '粉丝A',
    time: new Date('2026-04-18')
  },
  {
    id: 2,
    content: 'Vue3的讲解很详细，学到了很多新知识。',
    author: '学习者B',
    time: new Date('2026-04-17')
  },
  {
    id: 3,
    content: '前端性能优化的内容很有价值，推荐给大家！',
    author: '开发者C',
    time: new Date('2026-04-16')
  }
])

// ==================== 加载用户信息 ====================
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

// ==================== 生命周期 ====================
onMounted(() => {
  loadUserProfile()
  loadUserStats()
  fetchUserNotes() // 加载笔记数据
})

// ==================== 方法 ====================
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
  // 可调用删除 API 并刷新列表
}

const viewNote = (id: number) => {
  router.push(`/notes/${id}`)
}
</script>

<style scoped>
.personal-center {
  display: grid;
  grid-template-columns: 1fr 300px;
  grid-template-rows: auto auto auto 1fr;
  gap: 20px;
  min-height: 100vh;
  padding: 20px;
  background-color: #f5f5f5;
}

.user-header {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border-radius: 10px;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 20px;
}

.avatar-container {
  position: relative;
}

.edit-avatar {
  position: absolute;
  bottom: 0;
  right: 0;
  transform: translate(20%, 20%);
}

.user-details .nickname {
  margin: 0;
  font-size: 24px;
  font-weight: bold;
}

.user-details .signature {
  margin: 5px 0;
  opacity: 0.9;
}

.stats {
  display: flex;
  gap: 15px;
}

.stat-item {
  font-size: 14px;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.publish-btn {
  background-color: #67c23a;
  border-color: #67c23a;
}

.navigation {
  grid-column: 1 / -1;
  padding: 15px 20px;
  background: white;
  border-radius: 10px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.tab-container {
  flex: 1;
}


.content-main {
  grid-column: 1;
}

.sidebar {
  grid-column: 2;
}

.loading-container {
  background: white;
  border-radius: 10px;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.notes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: 20px;
}

.note-card {
  transition: all 0.3s ease;
}

.note-card:hover {
  transform: translateY(-5px);
  box-shadow: 0 10px 20px rgba(0,0,0,0.1);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.note-title {
  margin: 0;
  font-size: 16px;
  font-weight: bold;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.note-cover {
  margin: 10px 0;
  border-radius: 8px;
  overflow: hidden;
}

.image-error {
  width: 100%;
  height: 180px;
  background-color: #f2f2f2;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #999;
}

.note-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #909399;
  font-size: 12px;
  margin-bottom: 10px;
}

.note-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.sidebar {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.data-overview .overview-stats {
  display: flex;
  justify-content: space-around;
}

.stat-item {
  text-align: center;
}

.stat-value {
  font-size: 24px;
  font-weight: bold;
  color: #67c23a;
}

.stat-label {
  font-size: 12px;
  color: #909399;
}

.notes-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.note-item {
  display: flex;
  align-items: center;
  padding: 8px 0;
  cursor: pointer;
  border-bottom: 1px solid #eee;
}

.note-item:last-child {
  border-bottom: none;
}

.note-item:hover {
  background-color: #f5f5f5;
}

.index {
  display: inline-block;
  width: 20px;
  height: 20px;
  text-align: center;
  line-height: 20px;
  background-color: #67c23a;
  color: white;
  border-radius: 50%;
  font-size: 12px;
  margin-right: 10px;
}

.comments-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.comment-item {
  padding: 10px 0;
  border-bottom: 1px solid #eee;
}

.comment-item:last-child {
  border-bottom: none;
}

.comment-content {
  margin-bottom: 5px;
  font-size: 14px;
}

.comment-author {
  font-size: 12px;
  color: #909399;
}

/* 占位区域样式 */
.tab-placeholder {
  grid-column: 1 / -1;
  background: white;
  border-radius: 10px;
  padding: 60px 20px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  text-align: center;
}

@media (max-width: 1200px) {
  .personal-center {
    grid-template-columns: 1fr;
  }
  
  .sidebar {
    grid-column: 1;
  }
  
  .notes-grid {
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  }
}

@media (max-width: 768px) {
  .user-header {
    flex-direction: column;
    text-align: center;
    gap: 15px;
  }
  
  .header-actions {
    width: 100%;
    justify-content: center;
  }
  
  .navigation {
    flex-direction: column;
    gap: 10px;
  }
  
  .search-box {
    width: 100%;
  }
  
  .filter-bar {
    flex-direction: column;
    gap: 10px;
  }
  
  .notes-grid {
    grid-template-columns: 1fr;
  }
}
</style>
