<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { register, sendVerificationCode } from '@/api/user'
import type { RegisterRequest } from '@/types/user'
import { useAuthStore } from '@/stores/auth'

interface RegisterForm extends RegisterRequest {
  confirmPassword: string
}

const router = useRouter()
const authStore = useAuthStore()
const formRef = ref<FormInstance>()
const loading = ref(false)
const sendingCode = ref(false)
const codeSent = ref(false)
const countdown = ref(0)

const form = reactive<RegisterForm>({
  username: '',
  email: '',
  password: '',
  verificationCode: '',
  confirmPassword: '',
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

const validateEmail = (_rule: unknown, value: string, callback: (error?: Error) => void) => {
  const email = value.trim()
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  if (!email) {
    callback(new Error('请输入邮箱'))
    return
  }

  if (email.length > 191) {
    callback(new Error('邮箱长度不能超过191个字符'))
    return
  }

  if (!emailPattern.test(email)) {
    callback(new Error('邮箱格式不正确'))
    return
  }

  callback()
}

const rules: FormRules<RegisterForm> = {
  username: [
    { required: true, message: '请输入账号', trigger: 'blur' },
    { min: 3, max: 50, message: '账号长度应为3到50个字符', trigger: 'blur' },
  ],
  email: [{ validator: validateEmail, trigger: ['blur', 'change'] }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, max: 50, message: '密码长度应为6到50个字符', trigger: 'blur' },
  ],
  verificationCode: [
    { required: true, message: '请输入验证码', trigger: 'blur' },
    { pattern: /^\d{6}$/, message: '验证码必须为6位数字', trigger: 'blur' },
  ],
  confirmPassword: [{ validator: validateConfirmPassword, trigger: 'blur' }],
}

const handleSendCode = async () => {
  const email = form.email.trim()
  if (!email) {
    ElMessage.error('请先输入邮箱')
    return
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailPattern.test(email)) {
    ElMessage.error('请输入正确的邮箱地址')
    return
  }

  sendingCode.value = true
  try {
    await sendVerificationCode('REGISTER', email)
    ElMessage.success('验证码已发送，请查收邮件')
    codeSent.value = true
    countdown.value = 60
    const timer = setInterval(() => {
      countdown.value--
      if (countdown.value <= 0) {
        clearInterval(timer)
      }
    }, 1000)
  } finally {
    sendingCode.value = false
  }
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
        <p class="eyebrow">Notepia</p>
        <h1>创建你的课程笔记账号</h1>
        <p class="intro-text">
          邮箱用于后续找回账号和个人中心资料维护，头像注册后可在个人中心修改。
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
              :disabled="codeSent && countdown > 0"
              @click="handleSendCode"
            >
              {{ codeSent && countdown > 0 ? `${countdown}秒后重试` : '发送验证码' }}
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
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 48px 20px;
  background:
    linear-gradient(135deg, rgba(17, 103, 177, 0.12), transparent 38%),
    linear-gradient(315deg, rgba(34, 139, 96, 0.16), transparent 42%), #f6f8f5;
  color: #1d2b24;
}

.register-shell {
  width: min(960px, 100%);
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
  gap: 32px;
  align-items: center;
}

.register-intro {
  padding: 16px 0;
}

.eyebrow {
  margin: 0 0 16px;
  font-size: 14px;
  font-weight: 700;
  color: #1167b1;
  letter-spacing: 0;
}

.register-intro h1 {
  margin: 0;
  max-width: 560px;
  font-size: 48px;
  line-height: 1.08;
  font-weight: 800;
}

.intro-text {
  margin: 20px 0 0;
  max-width: 480px;
  color: #51645b;
  font-size: 17px;
  line-height: 1.8;
}

.register-form {
  padding: 32px;
  border: 1px solid #d9e2dc;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.88);
  box-shadow: 0 24px 60px rgba(25, 44, 35, 0.12);
}

.register-form h2 {
  margin: 0 0 24px;
  font-size: 24px;
  color: #1d2b24;
}

.register-button {
  width: 100%;
  margin-top: 8px;
  border-radius: 8px;
}

.verification-code-group {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  width: 100%;
}

.form-hint {
  margin: 6px 0 0;
  color: #8c8c8c;
  font-size: 12px;
  line-height: 1.4;
}

.form-footer {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 18px;
  color: #51645b;
  font-size: 14px;
}

.form-footer a {
  color: #1167b1;
  font-weight: 700;
  text-decoration: none;
}

@media (max-width: 760px) {
  .register-page {
    padding: 28px 16px;
  }

  .register-shell {
    grid-template-columns: 1fr;
    gap: 24px;
  }

  .register-intro h1 {
    font-size: 34px;
  }

  .register-form {
    padding: 24px;
  }

  .verification-code-group {
    grid-template-columns: 1fr;
  }

  .verification-code-group .el-button {
    width: 100%;
  }
}
</style>
