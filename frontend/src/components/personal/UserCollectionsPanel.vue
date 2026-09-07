<template>
  <div class="collections-panel">
    <div class="collections-header">
      <div>
        <p class="section-eyebrow">合集与系列</p>
        <h2>我的课程合集</h2>
      </div>
      <el-input
        v-model="searchQuery"
        placeholder="搜索课程名称"
        :prefix-icon="Search"
        class="search-box"
        clearable
      />
    </div>

    <main class="collections-main">
      <div v-if="loading" class="loading-container">
        <el-skeleton :rows="5" animated />
      </div>
      <el-empty
        v-else-if="filteredCollections.length === 0"
        :description="collections.length > 0 ? '没有找到匹配的课程' : '你还没有发布任何笔记'"
        :image-size="120"
      />
      <div v-else class="collections-grid">
        <el-card
          v-for="collection in filteredCollections"
          :key="collection.courseId"
          class="collection-card"
          shadow="never"
          @click="viewCollection(collection.courseId, collection.courseName)"
        >
          <template #header>
            <div class="card-header">
              <h3 class="collection-title">{{ collection.courseName }}</h3>
              <span class="collection-badge">{{ collection.department }}</span>
            </div>
          </template>

          <div class="collection-meta">
            <div class="meta-item">
              <el-icon><FolderOpened /></el-icon>
              <span>{{ collection.noteCount }} 篇笔记</span>
            </div>
            <div class="meta-item">
              <el-icon><View /></el-icon>
              <span>{{ collection.totalViews }} 次浏览</span>
            </div>
          </div>

          <div class="collection-footer">
            <div class="publish-time">
              <el-icon><Clock /></el-icon>
              最近更新: {{ formatDisplayDate(collection.latestNoteTime) }}
            </div>
          </div>
        </el-card>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { Clock, FolderOpened, Search, View } from '@element-plus/icons-vue'
import { formatDisplayDate } from '@/utils/format'
import { getUserCollections } from '@/api/collection'
import type { CourseCollection } from '@/types/collection'

const searchQuery = ref('')
const collections = ref<CourseCollection[]>([])
const loading = ref(false)

const router = useRouter()

const filteredCollections = computed(() => {
  const keyword = searchQuery.value.trim().toLowerCase()
  if (!keyword) {
    return collections.value
  }
  return collections.value.filter(
    (collection) =>
      collection.courseName.toLowerCase().includes(keyword) ||
      collection.department.toLowerCase().includes(keyword),
  )
})

async function loadCollections() {
  loading.value = true
  try {
    const result = await getUserCollections()
    collections.value = result || []
  } catch (error) {
    console.error('获取课程合集列表失败:', error)
    ElMessage.error('加载合集失败')
  } finally {
    loading.value = false
  }
}

function viewCollection(courseId: number, courseName: string) {
  void router.push({
    path: '/user/my-notes',
    query: {
      courseId: String(courseId),
      courseName,
    },
  })
}

onMounted(() => {
  void loadCollections()
})
</script>

<style scoped>
.collections-panel {
  display: contents;
}

.collections-header {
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

.collections-header h2 {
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

.collections-main {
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

.collections-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.collection-card {
  min-height: 170px;
  cursor: pointer;
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  transition:
    transform 0.18s ease,
    border-color 0.18s ease,
    box-shadow 0.18s ease;
}

.collection-card :deep(.el-card__header) {
  padding: 16px 16px 10px;
  border-bottom: 0;
}

.collection-card :deep(.el-card__body) {
  padding: 0 16px 16px;
}

.collection-card:hover {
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

.collection-title {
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

.collection-badge {
  flex: 0 0 auto;
  padding: 3px 7px;
  color: var(--pc-accent-strong);
  font-size: 12px;
  font-weight: 800;
  background: rgba(22, 125, 104, 0.1);
  border: 1px solid rgba(22, 125, 104, 0.2);
  border-radius: 8px;
}

.collection-meta {
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 12px 0;
  color: var(--pc-muted);
  font-size: 13px;
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.collection-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.publish-time {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--pc-muted);
  font-size: 13px;
}

@media (max-width: 768px) {
  .collections-header {
    align-items: stretch;
    flex-direction: column;
  }

  .search-box {
    width: 100%;
  }

  .collections-grid {
    grid-template-columns: 1fr;
  }
}
</style>
