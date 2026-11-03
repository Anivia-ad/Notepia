<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { sendVerificationCode } from '@/api/user'
import { put } from '@/utils/request'

const router = useRouter()
const formRef = ref<FormInstance>()
const loading = ref(false)
const sendingCode = ref(false)
const codeSent = ref(false)
const countdown = ref(0)

interface ResetPasswordForm {
  email: string
  verificationCode: string
  newPassword: string
  confirmPassword: string
}

type FormFieldValidator = (_rule: unknown, value: string, callback: (error?: Error) => void) => void

const form = reactive<ResetPasswordForm>({
  email: '',
  verificationCode: '',
  newPassword: '',
  confirmPassword: '',
})

const validateEmail: FormFieldValidator = (_rule, value, callback) => {
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!value) {
    callback(new Error('请输入邮箱'))
  } else if (!emailPattern.test(value)) {
    callback(new Error('邮箱格式不正确'))
  } else if (value.length > 191) {
    callback(new Error('邮箱长度不能超过191个字符'))
  } else {
    callback()
  }
}

const validateVerificationCode: FormFieldValidator = (_rule, value, callback) => {
  if (!value) {
    callback(new Error('请输入验证码'))
  } else if (!/^\d{6}$/.test(value)) {
    callback(new Error('验证码格式不正确'))
  } else {
    callback()
  }
}

const validatePasswordConfirmation: FormFieldValidator = (_rule, value, callback) => {
  if (form.newPassword && value !== form.newPassword) {
    callback(new Error('两次输入的密码不一致'))
  } else {
    callback()
  }
}

const rules: FormRules<ResetPasswordForm> = {
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { validator: validateEmail, trigger: ['blur', 'change'] }
  ],
  verificationCode: [
    { required: true, message: '请输入验证码', trigger: 'blur' },
    { validator: validateVerificationCode, trigger: 'blur' }
  ],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, max: 50, message: '密码长度应为6到50个字符', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    { validator: validatePasswordConfirmation, trigger: 'blur' }
  ]
}

// 发送验证码
async function handleSendCode() {
  if (!form.email) {
    ElMessage.error('请先输入邮箱')
    return
  }

  sendingCode.value = true
  try {
    await sendVerificationCode('PASSWORD_RESET', form.email)
    ElMessage.success('验证码已发送，请查收邮件')
    codeSent.value = true

    // 开始倒计时
    countdown.value = 60
    const timer = setInterval(() => {
      countdown.value--
      if (countdown.value <= 0) {
        clearInterval(timer)
      }
    }, 1000)
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '发送验证码失败')
  } finally {
    sendingCode.value = false
  }
}

// 重置密码
async function handleResetPassword() {
  if (!formRef.value) {
    return
  }

  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) {
    return
  }

  loading.value = true
  try {
    // 调用重置密码API
    await put<void>('/user/reset-password', {
      email: form.email,
      verificationCode: form.verificationCode,
      newPassword: form.newPassword
    })

    ElMessage.success('密码重置成功，请使用新密码登录')
    await router.push('/login')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '密码重置失败，请重试')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="reset-password-page">
    <section class="reset-password-shell">
      <div class="reset-password-intro">
        <p class="eyebrow">Notepia</p>
        <h1>忘记密码</h1>
        <p class="intro-text">通过邮箱验证重置密码。验证码将发送至你的注册邮箱，请确保邮箱地址正确。</p>
      </div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        class="reset-password-form"
        label-position="top"
        @submit.prevent="handleResetPassword"
      >
        <h2>重置密码</h2>

        <el-form-item label="注册邮箱" prop="email">
          <el-input
            v-model="form.email"
            placeholder="请输入注册时使用的邮箱"
            size="large"
            type="email"
            autocomplete="email"
          />
        </el-form-item>

        <el-form-item label="邮箱验证码" prop="verificationCode">
          <div class="verification-code-group">
            <el-input
              v-model="form.verificationCode"
              placeholder="请输入6位验证码"
              size="large"
              maxlength="6"
              style="flex: 1; margin-right: 12px"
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
          <p class="form-hint">验证码有效期5分钟</p>
        </el-form-item>

        <el-form-item label="新密码" prop="newPassword">
          <el-input
            v-model="form.newPassword"
            placeholder="请输入新密码（6-50位）"
            size="large"
            type="password"
            autocomplete="new-password"
            show-password
          />
        </el-form-item>

        <el-form-item label="确认密码" prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            placeholder="请再次输入新密码"
            size="large"
            type="password"
            autocomplete="new-password"
            show-password
            @keyup.enter="handleResetPassword"
          />
        </el-form-item>

        <el-button
          class="reset-button"
          type="primary"
          size="large"
          :loading="loading"
          native-type="submit"
        >
          重置密码
        </el-button>

        <div class="form-footer">
          <span>想起密码了？</span>
          <RouterLink to="/login">去登录</RouterLink>
        </div>
      </el-form>
    </section>
  </main>
</template>

<style scoped>
.reset-password-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 48px 20px;
  background:
    linear-gradient(135deg, rgba(17, 103, 177, 0.12), transparent 38%),
    linear-gradient(315deg, rgba(34, 139, 96, 0.16), transparent 42%), #f6f8f5;
  color: #1d2b24;
}

.reset-password-shell {
  width: min(960px, 100%);
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
  gap: 32px;
  align-items: center;
}

.reset-password-intro {
  padding: 16px 0;
}

.eyebrow {
  margin: 0 0 16px;
  font-size: 14px;
  font-weight: 700;
  color: #1167b1;
  letter-spacing: 0;
}

.reset-password-intro h1 {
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

.reset-password-form {
  padding: 32px;
  border: 1px solid #d9e2dc;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.88);
  box-shadow: 0 24px 60px rgba(25, 44, 35, 0.12);
}

.reset-password-form h2 {
  margin: 0 0 24px;
  font-size: 24px;
  color: #1d2b24;
}

.verification-code-group {
  display: flex;
  align-items: center;
  width: 100%;
}

.form-hint {
  margin: 6px 0 0;
  color: #8c8c8c;
  font-size: 12px;
  line-height: 1.4;
}

.reset-button {
  width: 100%;
  margin-top: 8px;
  border-radius: 8px;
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
  .reset-password-page {
    padding: 28px 16px;
  }

  .reset-password-shell {
    grid-template-columns: 1fr;
    gap: 24px;
  }

  .reset-password-intro h1 {
    font-size: 34px;
  }

  .reset-password-form {
    padding: 24px;
  }

  .verification-code-group {
    flex-direction: column;
    gap: 12px;
  }

  .verification-code-group .el-input {
    margin-right: 0 !important;
    width: 100%;
  }

  .verification-code-group .el-button {
    width: 100%;
  }
}
</style>
