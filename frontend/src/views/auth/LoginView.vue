<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { login } from '@/api/user'
import type { LoginRequest } from '@/types/user'
import { useAuthStore } from '@/stores/auth'
import { isAdminUser } from '@/utils/auth'
import {
  buildOAuthAuthorizeUrl,
  buildWeChatMpAuthorizeUrl,
  extractQueryString,
  isAdminRoutePath,
  sanitizeOAuthRedirect,
  sanitizePostLoginRedirect,
} from '@/utils/oauthRedirect'
import { isWeChatBrowser, shouldShowWeChatQuickLogin } from '@/utils/wechat'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const formRef = ref<FormInstance>()
const loading = ref(false)

const inWeChatBrowser = computed(() => isWeChatBrowser())
const showWeChatQuickLogin = computed(() =>
  shouldShowWeChatQuickLogin(authStore.isLoggedIn, inWeChatBrowser.value),
)
const wechatAuthorizeUrl = computed(() => buildWeChatMpAuthorizeUrl(route.query.redirect))
const githubAuthorizeUrl = computed(() => buildOAuthAuthorizeUrl('github', route.query.redirect))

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

    const rawRedirect = extractQueryString(route.query.redirect)

    if (inWeChatBrowser.value) {
      await router.push(sanitizeOAuthRedirect(rawRedirect))
      return
    }

    if (isAdminRoutePath(rawRedirect) && !isAdminUser(loginUser)) {
      ElMessage.error('当前账号无后台访问权限')
      await router.push('/courses')
      return
    }

    await router.push(
      sanitizePostLoginRedirect(rawRedirect, { allowAdmin: isAdminUser(loginUser) }),
    )
  } finally {
    loading.value = false
  }
}

const handleOAuthLogin = (provider = 'github') => {
  window.location.href =
    provider === 'github'
      ? githubAuthorizeUrl.value
      : buildOAuthAuthorizeUrl(provider, route.query.redirect)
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
        <h2>{{ showWeChatQuickLogin ? '欢迎来到 Notepia' : '账号登录' }}</h2>

        <section v-if="showWeChatQuickLogin" class="wechat-quick-login" aria-label="微信快捷登录">
          <p class="wechat-guide-text">
            当前处于微信环境，推荐使用微信一键授权登录，授权后自动返回原页面。
          </p>
          <a
            :href="wechatAuthorizeUrl"
            class="wechat-login-button"
            data-testid="wechat-quick-login-btn"
          >
            <svg class="wechat-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M9.5 4C5.36 4 2 6.91 2 10.5c0 2.04 1.09 3.86 2.81 5.05L4.1 18.2l2.9-1.45c.79.22 1.63.35 2.5.35.33 0 .66-.02.98-.05A5.86 5.86 0 0 1 10 14.7c0-3.26 3.02-5.9 6.75-5.9.34 0 .68.02 1.01.07C17.02 6.07 13.6 4 9.5 4Zm-2.5 5.3a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm4.75 1.2c-3.18 0-5.75 2.15-5.75 4.8s2.57 4.8 5.75 4.8c.66 0 1.29-.1 1.88-.27l2.22 1.12-.54-2.06c1.21-.94 1.94-2.2 1.94-3.59 0-2.65-2.57-4.8-5.75-4.8Zm-1.85 4.1a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7Zm3.7 0a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7Z"
              />
            </svg>
            <span>微信一键授权登录</span>
          </a>
          <div class="oauth-divider wechat-divider">
            <span>或使用账号密码登录</span>
          </div>
        </section>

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
  min-height: 44px;
  margin-top: 8px;
  border-radius: var(--radius-md);
}

.wechat-quick-login {
  margin-bottom: 16px;
}

.wechat-guide-text {
  margin: 0 0 12px;
  color: var(--app-subtle);
  font-size: 13px;
  line-height: 1.55;
}

.wechat-login-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 48px;
  padding: 0 16px;
  border: 1px solid var(--app-brand-fill);
  border-radius: var(--radius-md);
  background: var(--app-brand-fill);
  color: var(--app-on-brand);
  font-size: 15px;
  font-weight: 600;
  line-height: 1;
  text-decoration: none;
  transition:
    background-color 160ms var(--ease-out),
    border-color 160ms var(--ease-out);
}

.wechat-login-button:hover {
  border-color: var(--app-brand-hover);
  background: var(--app-brand-hover);
  color: var(--app-on-brand);
}

.wechat-icon {
  width: 20px;
  height: 20px;
  flex: 0 0 auto;
}

.wechat-divider {
  margin: 18px 0 8px;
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
  min-height: 44px;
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
    min-height: calc(100dvh - 108px);
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .login-shell {
    grid-template-columns: 1fr;
    gap: 20px;
  }

  .login-intro h1 {
    font-size: 26px;
  }

  .login-form {
    padding: 20px 16px;
  }

  .login-form :deep(.el-input__wrapper) {
    min-height: 44px;
  }

  .forgot-password a,
  .form-footer a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 6px;
  }

  .form-footer {
    align-items: center;
    margin-top: 8px;
  }
}
</style>
