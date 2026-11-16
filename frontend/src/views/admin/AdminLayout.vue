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
  router.push(path)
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
        <el-icon class="admin-brand-icon"><DataLine /></el-icon>
        <span class="admin-brand-text">Notepia Admin</span>
      </div>

      <el-menu
        class="admin-menu"
        :default-active="activeMenu"
        background-color="#ffffff"
        text-color="#303133"
        active-text-color="#409eff"
        @select="handleSelect"
      >
        <el-menu-item v-for="item in menuItems" :key="item.path" :index="item.path">
          <el-icon>
            <component :is="item.icon" />
          </el-icon>
          <span>{{ item.label }}</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="admin-header">
        <div>
          <div class="admin-title">{{ route.meta.title || '后台管理' }}</div>
          <div class="admin-subtitle">内容治理与平台运营工作区</div>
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
  min-height: calc(100vh - 67px);
  background: #f4f6f8;
}

.admin-aside {
  border-right: 1px solid #dfe6ee;
  background: #ffffff;
}

.admin-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 60px;
  padding: 0 20px;
  background: #304156;
  color: #ffffff;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.admin-brand-icon {
  font-size: 22px;
  color: #ffffff;
}

.admin-brand-text {
  font-size: 16px;
}

.admin-menu {
  border-right: 0;
  padding: 8px 0;
}

.admin-menu :deep(.el-menu-item) {
  height: 50px;
  line-height: 50px;
  margin: 2px 8px;
  padding: 0 16px !important;
  border-radius: 6px;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.admin-menu :deep(.el-menu-item .el-icon) {
  font-size: 18px;
  margin-right: 12px;
}

.admin-menu :deep(.el-menu-item:hover) {
  background: #ecf5ff;
  color: #409eff;
}

.admin-menu :deep(.el-menu-item.is-active) {
  background: #ecf5ff;
  color: #409eff;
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
  background: #409eff;
}

.admin-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 72px;
  border-bottom: 1px solid #dfe6ee;
  background: #ffffff;
}

.admin-title {
  color: #172026;
  font-size: 18px;
  font-weight: 800;
}

.admin-subtitle {
  margin-top: 4px;
  color: #66717d;
  font-size: 13px;
}

.admin-main {
  padding: 20px;
}
</style>
