<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { Lock, User } from '@element-plus/icons-vue'
import { adminLogin } from '@/api/adminAuth'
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
  username: [{ required: true, message: '请输入管理员账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
}

async function handleLogin() {
  if (!formRef.value) {
    return
  }

  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) {
    return
  }

  loading.value = true
  try {
    const adminUser = await adminLogin(form)

    if (!isAdminUser(adminUser)) {
      authStore.clearAdminUser()
      ElMessage.error('当前账号无后台访问权限')
      return
    }

    authStore.setAdminUser(adminUser)
    ElMessage.success('登录成功')

    const redirect =
      typeof route.query.redirect === 'string' ? route.query.redirect : '/admin/dashboard'
    await router.push(redirect.startsWith('/admin') ? redirect : '/admin/dashboard')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="admin-login-page">
    <section class="login-panel">
      <div class="brand-block">
        <div class="brand-mark" aria-hidden="true">N</div>
        <div>
          <h1>Notepia Admin</h1>
          <p>后台管理系统</p>
        </div>
      </div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        class="login-form"
        @keyup.enter="handleLogin"
      >
        <el-form-item prop="username">
          <el-input
            v-model="form.username"
            size="large"
            placeholder="管理员账号"
            autocomplete="username"
          >
            <template #prefix>
              <el-icon aria-hidden="true">
                <User />
              </el-icon>
            </template>
          </el-input>
        </el-form-item>

        <el-form-item prop="password">
          <el-input
            v-model="form.password"
            size="large"
            type="password"
            placeholder="密码"
            autocomplete="current-password"
            show-password
          >
            <template #prefix>
              <el-icon aria-hidden="true">
                <Lock />
              </el-icon>
            </template>
          </el-input>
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
      </el-form>
    </section>
  </main>
</template>

<style scoped>
.admin-login-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 32px 20px;
  background: var(--app-bg);
  color: var(--app-text);
}

.login-panel {
  width: min(420px, 100%);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  padding: 32px;
  background: var(--app-surface);
  box-shadow: var(--app-shadow-soft);
}

.brand-block {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 24px;
}

.brand-mark {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: var(--radius-md);
  background: var(--app-brand-fill);
  color: var(--app-on-brand);
  font-size: 20px;
  font-weight: 700;
}

.brand-block h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 700;
}

.brand-block p {
  margin: 4px 0 0;
  color: var(--app-muted);
  font-size: 13px;
}

.login-form {
  display: grid;
  gap: 4px;
}

.login-button {
  width: 100%;
  margin-top: 8px;
  border-radius: var(--radius-md);
}
</style>
