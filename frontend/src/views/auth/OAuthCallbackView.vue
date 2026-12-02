<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { extractQueryString, sanitizeOAuthRedirect } from '@/utils/oauthRedirect'
import { post } from '@/utils/request'
import type { LoginUser } from '@/types/user'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

onMounted(async () => {
  const errorMessage = extractQueryString(route.query.error)
  if (errorMessage) {
    ElMessage.error(errorMessage)
    await router.replace('/login')
    return
  }

  const targetRedirect = sanitizeOAuthRedirect(route.query.redirect)
  const ticket = extractQueryString(route.query.ticket)
  if (!ticket) {
    if (authStore.isLoggedIn) {
      await router.replace(targetRedirect)
      return
    }
    ElMessage.error('第三方登录失败')
    await router.replace('/login')
    return
  }
  try {
    const loginUser = await post<LoginUser>('/oauth/exchange', undefined, {
      params: {
        ticket,
      },
    })

    authStore.setLoginUser(loginUser)
    ElMessage.success('登录成功')
    await router.replace(targetRedirect)
  } catch {
    await router.replace('/login')
  }
})
</script>

<template>
  <main class="oauth-callback-page">
    <section class="oauth-status">
      <h1>正在完成登录</h1>
      <p>请稍候，正在同步第三方账号信息。</p>
    </section>
  </main>
</template>

<style scoped>
.oauth-callback-page {
  min-height: calc(100vh - 69px);
  display: grid;
  place-items: center;
  padding: 32px 24px;
  color: var(--app-text);
  background: var(--app-bg);
}

.oauth-status {
  width: min(420px, 100%);
  padding: 32px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  background: var(--app-surface);
  text-align: center;
  box-shadow: var(--app-shadow-soft);
}

.oauth-status h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--app-heading);
}

.oauth-status p {
  margin: 12px 0 0;
  color: var(--app-subtle);
  font-size: 15px;
  line-height: 1.65;
}

@media (max-width: 767px) {
  .oauth-callback-page {
    min-height: calc(100dvh - 108px);
    padding: 24px 16px calc(48px + var(--safe-area-bottom));
  }

  .oauth-status {
    padding: 24px 20px;
  }
}
</style>
