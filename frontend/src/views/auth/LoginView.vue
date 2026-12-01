<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { login } from '@/api/user'
import type { LoginRequest } from '@/types/user'
import { useAuthStore } from '@/stores/auth'
import { isAdminUser } from '@/utils/auth'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive<LoginRequest>({
  username: '',
  password: '',
})

const rules: FormRules<LoginRequest> = {
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
}

const handleLogin = async () => {
  if (!formRef.value) {
    return
  }

  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) {
    return
  }

  loading.value = true
  try {
    const loginUser = await login(form)
    authStore.setLoginUser(loginUser)
    ElMessage.success('登录成功')

    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/courses'

    if (redirect.startsWith('/admin') && !isAdminUser(loginUser)) {
      ElMessage.error('当前账号无后台访问权限')
      await router.push('/courses')
      return
    }

    await router.push(redirect)
  } finally {
    loading.value = false
  }
}

const handleOAuthLogin = (provider = 'github') => {
  window.location.href = `/api/oauth/authorize/${encodeURIComponent(provider)}`
}
</script>

<template>
  <main class="login-page">
    <section class="login-shell">
      <div class="login-intro">
        <h1>回到 Notepia</h1>
        <p class="intro-text">登录后可发布笔记、参与讨论，并使用笔记 AI 助手与思维导图。</p>
      </div>

      <el-form ref="formRef" :model="form" :rules="rules" class="login-form" label-position="top">
        <h2>账号登录</h2>

        <el-form-item label="账号" prop="username">
          <el-input
            v-model="form.username"
            placeholder="请输入账号"
            size="large"
            autocomplete="username"
          />
        </el-form-item>

        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            placeholder="请输入密码"
            size="large"
            type="password"
            autocomplete="current-password"
            show-password
            @keyup.enter="handleLogin"
          />
        </el-form-item>

        <el-button
          class="login-button"
          type="primary"
          size="large"
          :loading="loading"
          @click="handleLogin"
        >
          登录
        </el-button>

        <div class="oauth-divider">
          <span>或使用第三方账号登录</span>
        </div>

        <el-button class="github-button" size="large" @click="handleOAuthLogin('github')">
          <svg class="github-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path
              fill="currentColor"
              d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.65 7.65 0 0 1 8 3.86c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
            />
          </svg>
          GitHub 登录
        </el-button>

        <div class="forgot-password">
          <RouterLink to="/reset-password">忘记密码？</RouterLink>
        </div>

        <div class="form-footer">
          <span>还没有账号？</span>
          <RouterLink to="/register">去注册</RouterLink>
        </div>
      </el-form>
    </section>
  </main>
</template>

<style scoped>
.login-page {
  min-height: calc(100vh - 69px);
  display: grid;
  place-items: center;
  padding: 48px 24px;
  background: var(--app-bg);
  color: var(--app-text);
}

.login-shell {
  width: min(960px, 100%);
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 40px;
  align-items: center;
}

.login-intro {
  padding: 16px 0;
}

.login-intro h1 {
  margin: 0;
  max-width: 560px;
  color: var(--app-heading);
  font-size: 32px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.22;
}

.intro-text {
  margin: 16px 0 0;
  max-width: 480px;
  color: var(--app-subtle);
  font-size: 15px;
  line-height: 1.65;
}

.login-form {
  padding: 32px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-soft);
}

.login-form h2 {
  margin: 0 0 24px;
  font-size: 20px;
  font-weight: 600;
  color: var(--app-heading);
}

.login-button {
  width: 100%;
  margin-top: 8px;
  border-radius: var(--radius-md);
}

.oauth-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 20px 0 14px;
  color: var(--app-muted);
  font-size: 13px;
}

.oauth-divider::before,
.oauth-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--app-border-soft);
}

.github-button {
  width: 100%;
  border-radius: var(--radius-md);
  font-weight: 600;
}

.github-icon {
  width: 18px;
  height: 18px;
  margin-right: 8px;
  flex: 0 0 auto;
}

.forgot-password {
  text-align: right;
  margin-top: 12px;
}

.forgot-password a {
  color: var(--app-brand);
  font-size: 13px;
  font-weight: 600;
}

.forgot-password a:hover,
.form-footer a:hover {
  text-decoration: underline;
}

.form-footer {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 18px;
  color: var(--app-subtle);
  font-size: 15px;
}

.form-footer a {
  color: var(--app-brand);
  font-weight: 600;
}

@media (max-width: 767px) {
  .login-page {
    padding: 24px 16px 48px;
  }

  .login-shell {
    grid-template-columns: 1fr;
    gap: 24px;
  }

  .login-intro h1 {
    font-size: 28px;
  }

  .login-form {
    padding: 24px 20px;
  }
}
</style>
