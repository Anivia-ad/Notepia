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
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 32px 20px;
  color: #1d2b24;
  background:
    linear-gradient(135deg, rgba(17, 103, 177, 0.1), transparent 40%),
    linear-gradient(315deg, rgba(34, 139, 96, 0.14), transparent 42%), #f6f8f5;
}

.oauth-status {
  width: min(420px, 100%);
  padding: 28px;
  border: 1px solid #d9e2dc;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.9);
  text-align: center;
  box-shadow: 0 24px 60px rgba(25, 44, 35, 0.12);
}

.oauth-status h1 {
  margin: 0;
  font-size: 24px;
  color: #1d2b24;
}

.oauth-status p {
  margin: 12px 0 0;
  color: #51645b;
  line-height: 1.7;
}
</style>
