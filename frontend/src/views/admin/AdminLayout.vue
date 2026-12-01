<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ChatDotRound, DataLine, Document, Reading, SwitchButton } from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const activeMenu = computed(() => route.path)

const menuItems = [
  { path: '/admin/dashboard', label: '数据概览', icon: DataLine },
  { path: '/admin/notes', label: '笔记管理', icon: Document },
  { path: '/admin/comments', label: '评论管理', icon: ChatDotRound },
  { path: '/admin/courses', label: '课程管理', icon: Reading },
]

function handleSelect(path: string) {
  void router.push(path)
}

async function handleLogout() {
  authStore.clearAdminUser()
  ElMessage.success('已退出后台登录')
  await router.push('/admin/login')
}
</script>

<template>
  <el-container class="admin-shell">
    <el-aside class="admin-aside" width="220px">
      <div class="admin-brand">
        <el-icon class="admin-brand-icon" aria-hidden="true"><DataLine /></el-icon>
        <span class="admin-brand-text">Notepia Admin</span>
      </div>

      <el-menu
        class="admin-menu"
        :default-active="activeMenu"
        @select="handleSelect"
      >
        <el-menu-item v-for="item in menuItems" :key="item.path" :index="item.path">
          <el-icon aria-hidden="true">
            <component :is="item.icon" />
          </el-icon>
          <span>{{ item.label }}</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container class="admin-body">
      <el-header class="admin-header">
        <div>
          <h1 class="admin-title">{{ route.meta.title || '后台管理' }}</h1>
          <p class="admin-subtitle">内容治理与平台运营工作区</p>
        </div>

        <el-button :icon="SwitchButton" @click="handleLogout">退出后台登录</el-button>
      </el-header>

      <el-main class="admin-main">
        <RouterView />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.admin-shell {
  min-height: 100vh;
  background: var(--app-bg);
  color: var(--app-text);
}

.admin-aside {
  border-right: 1px solid var(--app-border);
  background: var(--app-surface);
}

.admin-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 64px;
  padding: 0 20px;
  background: var(--app-brand-fill);
  color: var(--app-on-brand);
  font-weight: 700;
  letter-spacing: -0.01em;
}

.admin-brand-icon {
  font-size: 20px;
  color: var(--app-on-brand);
}

.admin-brand-text {
  font-size: 16px;
}

.admin-menu {
  border-right: 0;
  padding: 12px 8px;
  background: transparent;
  --el-menu-bg-color: transparent;
  --el-menu-text-color: var(--app-text);
  --el-menu-active-color: var(--app-brand);
  --el-menu-hover-bg-color: var(--app-brand-soft);
}

.admin-menu :deep(.el-menu-item) {
  height: 44px;
  line-height: 44px;
  margin: 2px 0;
  padding: 0 14px !important;
  border-radius: var(--radius-sm);
  color: var(--app-text);
  font-size: 15px;
  font-weight: 500;
  transition:
    background-color 160ms var(--ease-out),
    color 160ms var(--ease-out);
}

.admin-menu :deep(.el-menu-item .el-icon) {
  font-size: 18px;
  margin-right: 10px;
}

.admin-menu :deep(.el-menu-item:hover) {
  background: var(--app-brand-soft);
  color: var(--app-brand);
}

.admin-menu :deep(.el-menu-item.is-active) {
  background: var(--app-brand-soft);
  color: var(--app-brand);
  font-weight: 600;
  position: relative;
}

.admin-menu :deep(.el-menu-item.is-active)::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--app-brand);
}

.admin-body {
  min-width: 0;
}

.admin-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 64px;
  padding: 0 24px;
  border-bottom: 1px solid var(--app-border);
  background: var(--app-surface);
}

.admin-title {
  margin: 0;
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.25;
}

.admin-subtitle {
  margin: 2px 0 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.4;
}

.admin-main {
  padding: 20px 24px 36px;
}

@media (max-width: 767px) {
  .admin-shell {
    flex-direction: column;
  }

  .admin-aside {
    width: 100% !important;
    border-right: 0;
    border-bottom: 1px solid var(--app-border);
  }

  .admin-menu {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
  }

  .admin-header {
    height: auto;
    padding: 12px 16px;
  }

  .admin-main {
    padding: 16px;
  }
}
</style>
