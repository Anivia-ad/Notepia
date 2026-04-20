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
      <el-tabs v-model="activeTab" class="tab-container" @tab-change="handleTabChange">
        <el-tab-pane label="主页" name="home"></el-tab-pane>
        <el-tab-pane label="动态" name="activity"></el-tab-pane>
        <el-tab-pane label="合集与系列" name="collections"></el-tab-pane>
      </el-tabs>
      <el-input 
        v-model="searchQuery" 
        placeholder="搜索笔记/用户" 
        prefix-icon="Search"
        class="search-box"
      />
    </nav>

    <!-- 右侧边栏 -->
    <aside class="sidebar">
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
          <div class="stat-item">
            <div class="stat-value">{{ formatNumber(userStats.totalCollections) }}</div>
            <div class="stat-label">总收藏量</div>
          </div>
        </div>
      </el-card>

      <!-- 热门笔记 -->
      <el-card class="popular-notes">
        <template #header>
          <div class="card-header">
            <el-icon><HotWater /></el-icon>
            <span>热门笔记（TOP3）</span>
          </div>
        </template>
        <ul class="notes-list">
          <li 
            v-for="(note, index) in popularNotes" 
            :key="note.id" 
            class="note-item"
            @click="viewNote(note.id)"
          >
            <span class="index">{{ index + 1 }}</span>
            <span class="title">{{ note.title }}</span>
          </li>
        </ul>
      </el-card>

      <!-- 最新评论 -->
      <el-card class="recent-comments">
        <template #header>
          <div class="card-header">
            <el-icon><ChatLineRound /></el-icon>
            <span>最新评论</span>
          </div>
        </template>
        <ul class="comments-list">
          <li v-for="comment in recentComments" :key="comment.id" class="comment-item">
            <div class="comment-content">{{ comment.content }}</div>
            <div class="comment-author">
              —— {{ comment.author }} · {{ formatDate(comment.time) }}
            </div>
          </li>
        </ul>
      </el-card>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { 
  Bell, 
  Setting, 
  Plus, 
  Search, 
  Star, 
  Clock, 
  View, 
  Comment, 
  TrendCharts, 
  HotWater, 
  ChatLineRound 
} from '@element-plus/icons-vue'
import { getUserProfile, getUserStats } from '@/api/user'
import type { UserProfile, UserStats } from '@/types/user'

const router = useRouter()

// 用户信息
const userInfo = ref<UserProfile>({
  userId: 0,
  username: '',
  nickname: '',
  signature: '',
  avatar: '',
  followers: 0,
  following: 0
})

// 用户统计数据
const userStats = ref<UserStats>({
  totalNotes: 0,
  totalViews: 0,
  totalCollections: 0
})

// 加载状态
const loading = ref(false)
const errorMessage = ref('')

// 导航状态
const activeTab = ref('home')
const searchQuery = ref('')

// 筛选状态
const filterType = ref('all')
const showTopOnly = ref(false)
const sortOrder = ref('latest')

// 示例笔记数据（后续可以从 API 获取）
const notes = ref([
  {
    id: 1,
    title: 'Python 数据结构与算法实战笔记（附 LeetCode 刷题总结）',
    coverImage: 'https://via.placeholder.com/300x180',
    publishTime: new Date('2026-04-15'),
    description: '梳理了数组、链表、树等核心数据结构，搭配 50+ 道高频算法题解析，适合算法入门到进阶...',
    views: 1200,
    likes: 86,
    collections: 152,
    comments: 23,
    type: 'original',
    isTop: true
  },
  {
    id: 2,
    title: '计算机网络自顶向下方法（第 8 版）重点整理',
    coverImage: 'https://via.placeholder.com/300x180',
    publishTime: new Date('2026-03-20'),
    description: '基于教材核心章节，提炼 TCP/IP 协议栈、网络层路由算法等考点，标注考试高频范围...',
    views: 980,
    likes: 72,
    collections: 118,
    comments: 15,
    type: 'original',
    isTop: false
  },
  {
    id: 3,
    title: 'Markdown 高效写作教程（附语法速查表）',
    coverImage: 'https://via.placeholder.com/300x180',
    publishTime: new Date('2026-02-10'),
    description: '新手快速上手 Markdown 语法，包含排版技巧、代码块高亮、公式编辑等实用内容...',
    views: 2500,
    likes: 198,
    collections: 320,
    comments: 45,
    type: 'original',
    isTop: false
  },
  {
    id: 4,
    title: 'Vue3 Composition API 实践指南',
    coverImage: 'https://via.placeholder.com/300x180',
    publishTime: new Date('2026-01-25'),
    description: '深入讲解 Vue3 的 Composition API，从基础用法到高级模式，提升开发效率...',
    views: 1800,
    likes: 142,
    collections: 220,
    comments: 38,
    type: 'original',
    isTop: false
  },
  {
    id: 5,
    title: '前端性能优化最佳实践',
    coverImage: 'https://via.placeholder.com/300x180',
    publishTime: new Date('2025-12-30'),
    description: '涵盖 Webpack 优化、懒加载、缓存策略等前端性能优化技巧，提升用户体验...',
    views: 3200,
    likes: 256,
    collections: 410,
    comments: 67,
    type: 'original',
    isTop: true
  }
])

// 热门笔记
const popularNotes = computed(() => {
  return [...notes.value]
    .sort((a, b) => b.views - a.views)
    .slice(0, 3)
})

// 最新评论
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

// 计算显示的笔记
const filteredNotes = computed(() => {
  let result = [...notes.value]
  
  // 类型过滤
  if (filterType.value !== 'all') {
    result = result.filter(note => note.type === filterType.value)
  }
  
  // 置顶过滤
  if (showTopOnly.value) {
    result = result.filter(note => note.isTop)
  }
  
  return result
})

// 排序后的笔记
const displayedNotes = computed(() => {
  let result = [...filteredNotes.value]
  
  switch (sortOrder.value) {
    case 'latest':
      result.sort((a, b) => b.publishTime.getTime() - a.publishTime.getTime())
      break
    case 'earliest':
      result.sort((a, b) => a.publishTime.getTime() - b.publishTime.getTime())
      break
    case 'most-read':
      result.sort((a, b) => b.views - a.views)
      break
    case 'most-liked':
      result.sort((a, b) => b.likes - a.likes)
      break
  }
  
  return result
})

// 加载用户信息
async function loadUserProfile() {
  loading.value = true
  errorMessage.value = ''
  
  try {
    const profile = await getUserProfile()
    userInfo.value = profile
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '用户信息加载失败'
    ElMessage.error(errorMessage.value)
  } finally {
    loading.value = false
  }
}

// 加载用户统计数据
async function loadUserStats() {
  try {
    const stats = await getUserStats()
    userStats.value = stats
  } catch (error) {
    console.error('用户统计数据加载失败:', error)
  }
}

// 页面加载时获取数据
onMounted(() => {
  loadUserProfile()
  loadUserStats()
})

// 方法
const setFilter = (type: string) => {
  filterType.value = type
}

const toggleTopFilter = () => {
  showTopOnly.value = !showTopOnly.value
}

const applySorting = () => {
  // 排序已在computed中处理
}

const formatNumber = (num: number): string => {
  if (num >= 10000) {
    return `${(num / 10000).toFixed(1)}万`
  }
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}k`
  }
  return num.toString()
}

const formatDate = (date: Date): string => {
  return date.toLocaleDateString('zh-CN', {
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

// 处理标签切换
const handleTabChange = (tabName: string) => {
  console.log('切换到标签:', tabName)
  // 这里可以添加切换标签时的逻辑，比如加载不同标签的数据
}

</script>

<style scoped>
.personal-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: 100vh;
  padding: 20px;
  background-color: #f5f5f5;
}

.user-header {
  width: 100%;
  max-width: 800px;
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
  width: 100%;
  max-width: 800px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 20px;
  background: white;
  border-radius: 10px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.tab-container {
  flex: 1;
}

.search-box {
  width: 250px;
}

.filter-bar {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 20px;
  background: white;
  border-radius: 10px;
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

.note-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #909399;
  font-size: 12px;
  margin-bottom: 10px;
}

.note-description {
  line-height: 1.5;
  color: #606266;
  margin: 10px 0;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.note-stats {
  display: flex;
  justify-content: space-between;
  padding: 10px 0;
  border-top: 1px solid #eee;
  border-bottom: 1px solid #eee;
  margin: 10px 0;
}

.stat {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: #909399;
}

.note-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.sidebar {
  width: 100%;
  max-width: 800px;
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

@media (max-width: 1200px) {
  .personal-center {
    grid-template-columns: 1fr;
    grid-template-areas:
      "header"
      "nav"
      "filter"
      "content"
      "sidebar";
  }
  
  .sidebar {
    grid-area: sidebar;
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