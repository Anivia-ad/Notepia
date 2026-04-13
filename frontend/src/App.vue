<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <RouterLink class="brand" to="/courses">校园 Markdown 笔记社区</RouterLink>

      <nav>
        <RouterLink to="/courses">课程</RouterLink>
        <RouterLink to="/notes">笔记</RouterLink>
      </nav>
    </header>

    <RouterView />
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  background: #f5f7f9;
}

.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid #dfe6ee;
  padding: 16px 24px;
  background: #ffffff;
}

.brand {
  color: #172026;
  font-weight: 700;
}

nav {
  display: flex;
  gap: 12px;
}

nav a {
  color: #53616f;
}

nav a.router-link-active {
  color: #2f6f73;
  font-weight: 700;
}
</style>
