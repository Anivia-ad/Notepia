<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowDown, SwitchButton, Upload, User } from '@element-plus/icons-vue'
import AppFloatingTools from '@/components/AppFloatingTools.vue'
import GlobalNoteSearch from '@/components/GlobalNoteSearch.vue'
import { getUserProfile } from '@/api/user'
import { useChineseConversion } from '@/composables/useChineseConversion'
import { useUiPreferencesStore } from '@/stores/uiPreferences'
import { useAuthStore } from '@/stores/auth'
import { storeToRefs } from 'pinia'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { loginUser } = storeToRefs(authStore)
const uiPreferences = useUiPreferencesStore()
const { chineseMode } = storeToRefs(uiPreferences)

const isAdminRoute = computed(() => route.path.startsWith('/admin'))

useChineseConversion(chineseMode)


const displayName = computed(() => {
  return loginUser.value?.nickname?.trim() || loginUser.value?.username || ''
})

const avatarText = computed(() => {
  return displayName.value.slice(0, 1).toUpperCase() || 'U'
})

watch(
  () => [loginUser.value?.token, isAdminRoute.value] as const,
  async ([token, adminRoute]) => {
    if (!token || adminRoute || !loginUser.value) {
      return
    }
    try {
      const profile = await getUserProfile()
      const nextNickname = profile.nickname ?? null
      if (
        authStore.loginUser?.userId === profile.userId &&
        authStore.loginUser.nickname !== nextNickname
      ) {
        authStore.setLoginUser({
          ...authStore.loginUser,
          nickname: nextNickname,
        })
      }
    } catch {
      // 忽略静默同步失败，保留用户名回退显示
    }
  },
  { immediate: true },
)

async function handleUserCommand(command: string) {
  if (command === 'profile') {
    await router.push('/user/personal-center')
    return
  }

  if (command === 'logout') {
    authStore.clearLoginUser()
    ElMessage.success('已退出登录')
    await router.push('/login')
  }
}
</script>

<template>
  <div class="app-shell">
    <header v-if="!isAdminRoute" class="app-header">
      <RouterLink class="brand" to="/courses">Notepia</RouterLink>

      <GlobalNoteSearch />

      <div class="header-right">
        <nav>
          <RouterLink to="/courses">课程</RouterLink>
          <RouterLink to="/notes">笔记</RouterLink>
        </nav>

        <RouterLink v-if="loginUser" class="publish-link" to="/note/publish" aria-label="发布笔记">
          <el-icon>
            <Upload />
          </el-icon>
          <span>发布笔记</span>
        </RouterLink>

        <el-dropdown v-if="loginUser" trigger="click" @command="handleUserCommand">
          <button class="user-profile" type="button">
            <el-avatar v-if="loginUser.avatar" :size="34" :src="loginUser.avatar" />
            <el-avatar v-else :size="34" class="user-avatar">{{ avatarText }}</el-avatar>
            <span class="username">{{ displayName }}</span>
            <el-icon class="dropdown-arrow">
              <ArrowDown />
            </el-icon>
          </button>

          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="profile">
                <el-icon>
                  <User />
                </el-icon>
                <span>个人中心</span>
              </el-dropdown-item>

              <el-dropdown-item command="logout" divided>
                <el-icon>
                  <SwitchButton />
                </el-icon>
                <span>退出登录</span>
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <RouterLink v-else class="login-link" to="/login">登录</RouterLink>
      </div>
    </header>

    <RouterView />

    <AppFloatingTools v-if="!isAdminRoute" />
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  background: var(--app-bg);
  color: var(--app-text);
}

.app-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid var(--app-border);
  padding: 16px 24px;
  background: var(--app-surface-elevated);
  backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
  -webkit-backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
}

.brand {
  flex: 0 0 auto;
  color: var(--app-heading);
  font-weight: 700;
}

.header-right {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 20px;
}

nav {
  display: flex;
  gap: 12px;
}

nav a {
  color: var(--app-muted);
}

nav a.router-link-active {
  color: var(--app-accent);
  font-weight: 700;
}

.user-profile {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  border: 0;
  border-radius: 8px;
  padding: 4px 8px;
  background: transparent;
  color: var(--app-heading);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.publish-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--app-accent);
  border-radius: 8px;
  padding: 7px 12px;
  background: var(--app-accent);
  color: var(--app-on-accent);
  font-weight: 700;
  line-height: 1;
}

.publish-link:hover {
  border-color: var(--app-accent-strong);
  background: var(--app-accent-strong);
  color: var(--app-on-accent);
}

.user-profile:hover {
  background: var(--app-accent-soft);
}

.user-avatar {
  background: var(--app-accent);
  color: var(--app-on-accent);
}

.username {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dropdown-arrow {
  color: var(--app-muted);
  font-size: 14px;
}

.login-link {
  color: var(--app-accent);
  font-weight: 700;
}

:global(html[data-theme='dark'] .app-shell) {
  background:
    radial-gradient(circle at 16% -8%, rgba(100, 210, 255, 0.18), transparent 28%),
    radial-gradient(circle at 86% 8%, rgba(94, 92, 230, 0.12), transparent 24%),
    linear-gradient(180deg, #2c2c2e 0%, var(--app-bg) 26%, #111113 100%);
}

:global(html[data-theme='dark'] .app-header) {
  border-bottom-color: rgba(255, 255, 255, 0.12);
  background: rgba(28, 28, 30, 0.7);
  box-shadow: 0 1px 0 rgba(255, 255, 255, 0.06) inset;
}

@media (max-width: 640px) {
  .app-header {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 16px;
    row-gap: 12px;
  }

  .header-right {
    grid-column: 2 / -1;
    width: auto;
    justify-content: space-between;
    gap: 12px;
  }

  .app-header :deep(.global-search) {
    grid-column: 1 / -1;
    grid-row: 2;
  }

  .username {
    max-width: 88px;
  }

  .publish-link span {
    display: none;
  }

  .publish-link {
    padding: 8px;
  }
}
</style>
