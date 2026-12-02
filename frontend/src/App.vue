<script setup lang="ts">
import { computed, watch, watchEffect } from 'vue'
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
import { sanitizeOAuthRedirect } from '@/utils/oauthRedirect'
import {
  isWeChatBrowser,
  shouldExposeAdminEntry,
  syncWeChatDocumentClass,
} from '@/utils/wechat'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { loginUser } = storeToRefs(authStore)
const uiPreferences = useUiPreferencesStore()
const { chineseMode } = storeToRefs(uiPreferences)

const inWeChatBrowser = computed(() => isWeChatBrowser())
const canExposeAdminEntry = computed(() => shouldExposeAdminEntry(inWeChatBrowser.value))
const isAdminRoute = computed(() => route.path.startsWith('/admin'))
const isAiEntryRoute = computed(() => route.path === '/ai-chat' || route.path === '/mindmap')

const AUTH_PUBLIC_PATHS = new Set(['/login', '/register', '/reset-password', '/oauth/callback'])
const loginRouteLocation = computed(() => {
  if (AUTH_PUBLIC_PATHS.has(route.path) || isAdminRoute.value) {
    return '/login'
  }
  return {
    path: '/login',
    query: {
      redirect: sanitizeOAuthRedirect(route.fullPath),
    },
  }
})

watchEffect(() => {
  syncWeChatDocumentClass(inWeChatBrowser.value)
})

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
  <div
    class="app-shell"
    :class="{ 'is-wechat-h5': inWeChatBrowser }"
    :data-admin-entry-allowed="canExposeAdminEntry ? 'true' : 'false'"
  >
    <header v-if="!isAdminRoute" class="app-header">
      <RouterLink class="brand" to="/courses">Notepia</RouterLink>

      <GlobalNoteSearch />

      <div class="header-right">
        <nav aria-label="主导航">
          <RouterLink to="/courses">课程</RouterLink>
          <RouterLink to="/notes">笔记</RouterLink>
          <RouterLink to="/ai-chat" :class="{ 'router-link-active': isAiEntryRoute }">
            AI 助学
          </RouterLink>
        </nav>

        <RouterLink v-if="loginUser" class="publish-link" to="/note/publish" aria-label="发布笔记">
          <el-icon aria-hidden="true">
            <Upload />
          </el-icon>
          <span>发布笔记</span>
        </RouterLink>

        <el-dropdown v-if="loginUser" trigger="click" @command="handleUserCommand">
          <button class="user-profile" type="button">
            <el-avatar v-if="loginUser.avatar" :size="32" :src="loginUser.avatar" />
            <el-avatar v-else :size="32" class="user-avatar">{{ avatarText }}</el-avatar>
            <span class="username">{{ displayName }}</span>
            <el-icon class="dropdown-arrow" aria-hidden="true">
              <ArrowDown />
            </el-icon>
          </button>

          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="profile">
                <el-icon aria-hidden="true">
                  <User />
                </el-icon>
                <span>个人中心</span>
              </el-dropdown-item>

              <el-dropdown-item command="logout" divided>
                <el-icon aria-hidden="true">
                  <SwitchButton />
                </el-icon>
                <span>退出登录</span>
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <RouterLink v-else class="login-link" :to="loginRouteLocation">登录</RouterLink>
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
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid var(--app-border);
  padding: 12px 24px;
  background: var(--app-surface-elevated);
  backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
  -webkit-backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
}

.brand {
  flex: 0 0 auto;
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.header-right {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 20px;
}

nav {
  display: flex;
  align-items: center;
  gap: 18px;
}

nav a {
  padding: 6px 2px;
  color: var(--app-subtle);
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
  transition: color 160ms var(--ease-out);
}

nav a:hover {
  color: var(--app-heading);
}

nav a.router-link-active {
  color: var(--app-brand);
  font-weight: 600;
}

.user-profile {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 0;
  border-radius: var(--radius-md);
  padding: 4px 8px 4px 4px;
  background: transparent;
  color: var(--app-heading);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 160ms var(--ease-out);
}

.publish-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  border: 1px solid var(--app-brand-fill);
  border-radius: var(--radius-md);
  padding: 0 14px;
  background: var(--app-brand-fill);
  color: var(--app-on-brand);
  font-size: 15px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  transition:
    background-color 160ms var(--ease-out),
    border-color 160ms var(--ease-out);
}

.publish-link:hover {
  border-color: var(--app-brand-hover);
  background: var(--app-brand-hover);
  color: var(--app-on-brand);
}

.user-profile:hover {
  background: var(--app-brand-soft);
}

.user-avatar {
  background: var(--app-brand-fill);
  color: var(--app-on-brand);
  font-size: 13px;
  font-weight: 600;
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
  color: var(--app-brand);
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
  transition: color 160ms var(--ease-out);
}

.login-link:hover {
  color: var(--app-brand-hover);
}

@media (max-width: 767px) {
  .app-header {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    column-gap: 8px;
    row-gap: 8px;
    padding: max(10px, var(--safe-area-top)) max(16px, var(--safe-area-right)) 10px
      max(16px, var(--safe-area-left));
  }

  .brand {
    display: inline-flex;
    align-items: center;
    min-height: var(--touch-target-min);
    font-size: 18px;
  }

  .header-right {
    justify-content: flex-end;
    gap: 4px;
    min-width: 0;
  }

  nav {
    gap: 2px;
  }

  nav a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--touch-target-min);
    min-height: var(--touch-target-min);
    padding: 0 6px;
    font-size: 14px;
  }

  .app-header :deep(.global-search) {
    grid-column: 1 / -1;
    grid-row: 2;
  }

  .username,
  .dropdown-arrow {
    display: none;
  }

  .user-profile {
    min-width: var(--touch-target-min);
    min-height: var(--touch-target-min);
    padding: 0 4px;
    justify-content: center;
  }

  .publish-link span {
    display: none;
  }

  .publish-link {
    width: var(--touch-target-min);
    height: var(--touch-target-min);
    min-width: var(--touch-target-min);
    min-height: var(--touch-target-min);
    padding: 0;
    justify-content: center;
  }

  .login-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--touch-target-min);
    min-height: var(--touch-target-min);
    padding: 0 8px;
  }
}

@media (max-width: 359px) {
  .header-right {
    flex-wrap: wrap;
  }
}
</style>
