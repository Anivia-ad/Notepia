<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { listCourse } from '@/api/course'
import type { Course } from '@/types/course'
import { RouterLink } from 'vue-router'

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
      <p class="eyebrow">课程广场</p>
      <h1>选择课程，浏览同学分享的 Markdown 笔记</h1>
      <p class="summary">课程将作为后续笔记筛选和发布归属的基础维度。</p>
    </section>

    <el-alert
      v-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="course-alert"
    />

    <el-skeleton v-if="loading" :rows="6" animated />

    <el-empty v-else-if="!courses.length && !errorMessage" description="暂无课程" />

    <section v-else class="course-grid">
      <article v-for="course in courses" :key="course.id" class="course-card">
        <div>
          <h2>{{ course.name }}</h2>
          <p>{{ course.department }}</p>
        </div>

        <router-link :to="{ path: '/notes', query: { courseId: course.id } }">
          <el-button type="primary" plain>查看笔记</el-button>
        </router-link>
      </article>
    </section>
  </main>
</template>

<style scoped>
.course-page {
  width: min(1080px, 100%);
  margin: 0 auto;
  padding: 32px 20px;
}

.course-header {
  margin-bottom: 24px;
}

.eyebrow {
  margin: 0 0 8px;
  color: var(--app-accent);
  font-weight: 700;
}

.course-header h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 32px;
  line-height: 1.25;
}

.summary {
  margin: 12px 0 0;
  color: var(--app-subtle);
}

.course-alert {
  margin-bottom: 20px;
}

.course-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 16px;
}

.course-card {
  display: flex;
  min-height: 140px;
  flex-direction: column;
  justify-content: space-between;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 18px;
  background: var(--app-surface);
}

.course-card h2 {
  margin: 0 0 10px;
  color: var(--app-heading);
  font-size: 18px;
}

.course-card p {
  margin: 0;
  color: var(--app-muted);
}
</style>
