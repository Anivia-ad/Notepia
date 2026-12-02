<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { register } from '@/api/user'
import { useVerificationCode } from '@/composables/useVerificationCode'
import type { RegisterRequest } from '@/types/user'
import { useAuthStore } from '@/stores/auth'
import { createVerificationCodeRules, emailValidator } from '@/utils/validation'

interface RegisterForm extends RegisterRequest {
  confirmPassword: string
}

const router = useRouter()
const authStore = useAuthStore()
const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive<RegisterForm>({
  username: '',
  email: '',
  password: '',
  verificationCode: '',
  confirmPassword: '',
})

const {
  sendingCode,
  sendDisabled,
  buttonText,
  sendCode: handleSendCode,
} = useVerificationCode({
  purpose: 'REGISTER',
  getEmail: () => form.email,
})

const validateConfirmPassword = (
  _rule: unknown,
  value: string,
  callback: (error?: Error) => void,
) => {
  if (!value) {
    callback(new Error('请再次输入密码'))
    return
  }

  if (value !== form.password) {
    callback(new Error('两次输入的密码不一致'))
    return
  }

  callback()
}

const rules: FormRules<RegisterForm> = {
  username: [
    { required: true, message: '请输入账号', trigger: 'blur' },
    { min: 3, max: 50, message: '账号长度应为3到50个字符', trigger: 'blur' },
  ],
  email: [{ validator: emailValidator, trigger: ['blur', 'change'] }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, max: 50, message: '密码长度应为6到50个字符', trigger: 'blur' },
  ],
  verificationCode: createVerificationCodeRules(),
  confirmPassword: [{ validator: validateConfirmPassword, trigger: 'blur' }],
}

const handleRegister = async () => {
  if (!formRef.value) {
    return
  }

  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) {
    return
  }

  loading.value = true
  try {
    const loginUser = await register({
      username: form.username.trim(),
      email: form.email.trim(),
      password: form.password,
      verificationCode: form.verificationCode.trim(),
    })
    authStore.setLoginUser(loginUser)
    ElMessage.success('注册成功')
    await router.push('/courses')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="register-page">
    <section class="register-shell">
      <div class="register-intro">
        <h1>创建你的课程笔记账号</h1>
        <p class="intro-text">
          邮箱用于找回账号与安全验证，昵称和个人简介注册后可在个人中心修改。
        </p>
      </div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        class="register-form"
        label-position="top"
      >
        <h2>账号注册</h2>

        <el-form-item label="账号" prop="username">
          <el-input
            v-model="form.username"
            placeholder="请输入账号"
            size="large"
            autocomplete="username"
          />
        </el-form-item>

        <el-form-item label="邮箱" prop="email">
          <el-input
            v-model="form.email"
            placeholder="请输入邮箱"
            size="large"
            autocomplete="email"
          />
        </el-form-item>

        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            placeholder="请输入密码"
            size="large"
            type="password"
            autocomplete="new-password"
            show-password
          />
        </el-form-item>

        <el-form-item label="邮箱验证码" prop="verificationCode">
          <div class="verification-code-group">
            <el-input
              v-model="form.verificationCode"
              placeholder="请输入6位验证码"
              size="large"
              maxlength="6"
            />
            <el-button
              type="primary"
              plain
              size="large"
              :loading="sendingCode"
              :disabled="sendDisabled"
              @click="handleSendCode"
            >
              {{ buttonText }}
            </el-button>
          </div>
          <p class="form-hint">验证码将发送到你填写的邮箱，有效期5分钟</p>
        </el-form-item>

        <el-form-item label="确认密码" prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            placeholder="请再次输入密码"
            size="large"
            type="password"
            autocomplete="new-password"
            show-password
            @keyup.enter="handleRegister"
          />
        </el-form-item>

        <el-button
          class="register-button"
          type="primary"
          size="large"
          :loading="loading"
          @click="handleRegister"
        >
          注册并登录
        </el-button>

        <div class="form-footer">
          <span>已有账号？</span>
          <RouterLink to="/login">去登录</RouterLink>
        </div>
      </el-form>
    </section>
  </main>
</template>

<style scoped>
.register-page {
  min-height: calc(100vh - 69px);
  display: grid;
  place-items: center;
  padding: 48px 24px;
  background: var(--app-bg);
  color: var(--app-text);
}

.register-shell {
  width: min(960px, 100%);
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 40px;
  align-items: center;
}

.register-intro {
  padding: 16px 0;
}

.register-intro h1 {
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

.register-form {
  padding: 32px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-soft);
}

.register-form h2 {
  margin: 0 0 24px;
  font-size: 20px;
  font-weight: 600;
  color: var(--app-heading);
}

.register-button {
  width: 100%;
  margin-top: 8px;
  border-radius: var(--radius-md);
}

.verification-code-group {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  width: 100%;
}

.form-hint {
  margin: 6px 0 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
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

.form-footer a:hover {
  text-decoration: underline;
}

@media (max-width: 767px) {
  .register-page {
    min-height: calc(100dvh - 108px);
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .register-shell {
    grid-template-columns: 1fr;
    gap: 20px;
  }

  .register-intro h1 {
    font-size: 26px;
  }

  .register-form {
    padding: 20px 16px;
  }

  .register-form :deep(.el-input__wrapper),
  .register-button {
    min-height: 44px;
  }

  .verification-code-group {
    grid-template-columns: 1fr;
  }

  .verification-code-group .el-button {
    width: 100%;
    min-height: 44px;
  }

  .form-footer {
    align-items: center;
  }

  .form-footer a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 6px;
  }
}
</style>
