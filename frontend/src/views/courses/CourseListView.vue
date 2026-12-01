<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { listCourse } from '@/api/course'
import type { Course } from '@/types/course'

const courses = ref<Course[]>([])
const loading = ref(false)
const errorMessage = ref('')

async function loadCourses() {
  loading.value = true
  errorMessage.value = ''

  try {
    courses.value = await listCourse()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '课程列表加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadCourses()
})
</script>

<template>
  <main class="course-page">
    <section class="course-header">
      <h1>选择课程</h1>
      <p class="summary">按课程浏览同学整理的 Markdown 学习笔记。</p>
    </section>

    <el-alert
      v-if="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="course-alert"
    >
      <template #title>
        <div class="alert-row">
          <span>{{ errorMessage }}</span>
          <el-button size="small" type="primary" plain @click="loadCourses">重新加载</el-button>
        </div>
      </template>
    </el-alert>

    <el-skeleton v-if="loading" :rows="6" animated />

    <el-empty v-else-if="!courses.length && !errorMessage" description="暂无课程" />

    <section v-else class="course-grid">
      <RouterLink
        v-for="course in courses"
        :key="course.id"
        class="course-card"
        :to="{ path: '/notes', query: { courseId: course.id } }"
      >
        <h2>{{ course.name }}</h2>
        <p class="course-department">{{ course.department }}</p>
      </RouterLink>
    </section>

    <footer class="course-footer">
      <span class="course-footer-brand">Notepia · 码头牛批小组</span>
      <span class="course-footer-sep" aria-hidden="true">|</span>
      <RouterLink class="course-about-link" to="/about">关于</RouterLink>
    </footer>
  </main>
</template>

<style scoped>
.course-page {
  width: min(1120px, 100%);
  margin: 0 auto;
  padding: 32px 24px 64px;
}

.course-header {
  margin-bottom: 24px;
}

.course-header h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.22;
}

.summary {
  margin: 8px 0 0;
  max-width: 65ch;
  color: var(--app-subtle);
  font-size: 15px;
  line-height: 1.65;
}

.course-alert {
  margin-bottom: 20px;
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.course-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(248px, 1fr));
  gap: 16px;
}

.course-card {
  display: flex;
  min-width: 0;
  min-height: 112px;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  padding: 20px;
  background: var(--app-surface);
  color: inherit;
  transition:
    border-color 180ms var(--ease-out),
    transform 180ms var(--ease-out);
}

.course-card:hover {
  border-color: var(--app-brand);
}

@media (prefers-reduced-motion: no-preference) {
  .course-card:hover {
    transform: translateY(-1px);
  }
}

.course-card h2 {
  margin: 0;
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.3;
  overflow-wrap: break-word;
}

.course-department {
  margin: 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
  overflow-wrap: break-word;
}

.course-footer {
  margin-top: 40px;
  padding: 18px 64px calc(8px + env(safe-area-inset-bottom)) 0;
  border-top: 1px solid var(--app-border-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  color: var(--app-muted);
  font-size: 13px;
}

.course-footer-sep {
  color: var(--app-border);
}

.course-about-link {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  color: var(--app-brand);
  font-weight: 600;
  transition:
    background-color 160ms var(--ease-out),
    color 160ms var(--ease-out);
}

.course-about-link:hover {
  background: var(--app-brand-soft);
  color: var(--app-brand-hover);
}

@media (max-width: 767px) {
  .course-page {
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .course-header h1 {
    font-size: 26px;
  }

  .course-grid {
    grid-template-columns: 1fr;
  }

  .alert-row :deep(.el-button) {
    min-height: var(--touch-target-min);
  }
}
</style>
