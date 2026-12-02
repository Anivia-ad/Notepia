<template>
  <div class="collections-panel">
    <div class="collections-header">
      <h2>我的课程合集</h2>
      <el-input
        v-model="searchQuery"
        placeholder="搜索课程名称"
        aria-label="搜索课程合集"
        :prefix-icon="Search"
        class="search-box"
        clearable
      />
    </div>

    <div class="collections-main">
      <div v-if="loading" class="loading-container">
        <el-skeleton :rows="5" animated />
      </div>
      <el-empty
        v-else-if="filteredCollections.length === 0"
        :description="collections.length > 0 ? '没有找到匹配的课程' : '你还没有发布任何笔记'"
        :image-size="112"
      />
      <div v-else class="collections-grid">
        <RouterLink
          v-for="collection in filteredCollections"
          :key="collection.courseId"
          class="collection-card"
          :to="{
            path: '/user/my-notes',
            query: {
              courseId: String(collection.courseId),
              courseName: collection.courseName,
            },
          }"
        >
          <div class="card-header">
            <h3 class="collection-title">{{ collection.courseName }}</h3>
            <span class="collection-department">{{ collection.department }}</span>
          </div>

          <div class="collection-meta tabular-nums">
            <span>{{ collection.noteCount }} 篇笔记</span>
            <span aria-hidden="true">·</span>
            <span>{{ collection.totalViews }} 次浏览</span>
            <span aria-hidden="true">·</span>
            <span>更新于 {{ formatDisplayDate(collection.latestNoteTime) }}</span>
          </div>
        </RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import { formatDisplayDate } from '@/utils/format'
import { getUserCollections } from '@/api/collection'
import type { CourseCollection } from '@/types/collection'

const searchQuery = ref('')
const collections = ref<CourseCollection[]>([])
const loading = ref(false)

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
  } catch {
    ElMessage.error('加载合集失败')
  } finally {
    loading.value = false
  }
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
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.collections-header h2 {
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

.collections-main {
  grid-column: 1;
  min-width: 0;
}

.loading-container {
  padding: 20px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
}

.collections-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.collection-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  min-height: 132px;
  padding: 20px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface);
  color: inherit;
  transition:
    border-color 180ms var(--ease-out),
    transform 180ms var(--ease-out);
}

.collection-card:hover {
  border-color: var(--app-brand);
}

@media (prefers-reduced-motion: no-preference) {
  .collection-card:hover {
    transform: translateY(-1px);
  }
}

.card-header {
  display: grid;
  gap: 6px;
}

.collection-title {
  margin: 0;
  color: var(--app-heading);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: break-word;
}

.collection-department {
  color: var(--app-muted);
  font-size: 13px;
  overflow-wrap: break-word;
}

.collection-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

@media (max-width: 767px) {
  .collections-header {
    align-items: stretch;
    flex-direction: column;
  }

  .search-box {
    width: 100%;
  }

  .search-box :deep(.el-input__wrapper) {
    min-height: var(--touch-target-min);
  }

  .collections-grid {
    grid-template-columns: 1fr;
  }
}
</style>
