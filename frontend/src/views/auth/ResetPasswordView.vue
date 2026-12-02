<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { useVerificationCode } from '@/composables/useVerificationCode'
import { put } from '@/utils/request'
import {
  createVerificationCodeRules,
  emailValidator,
  type FormFieldValidator,
} from '@/utils/validation'

const router = useRouter()
const formRef = ref<FormInstance>()
const loading = ref(false)

interface ResetPasswordForm {
  email: string
  verificationCode: string
  newPassword: string
  confirmPassword: string
}

const form = reactive<ResetPasswordForm>({
  email: '',
  verificationCode: '',
  newPassword: '',
  confirmPassword: '',
})

const {
  sendingCode,
  sendDisabled,
  buttonText,
  sendCode: handleSendCode,
} = useVerificationCode({
  purpose: 'PASSWORD_RESET',
  getEmail: () => form.email,
})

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
    { validator: emailValidator, trigger: ['blur', 'change'] },
  ],
  verificationCode: createVerificationCodeRules(),
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, max: 50, message: '密码长度应为6到50个字符', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    { validator: validatePasswordConfirmation, trigger: 'blur' },
  ],
}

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
    await put<void>('/user/reset-password', {
      email: form.email,
      verificationCode: form.verificationCode,
      newPassword: form.newPassword,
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
        <h1>忘记密码</h1>
        <p class="intro-text">
          通过邮箱验证重置密码。验证码将发送至你的注册邮箱，请确保邮箱地址正确。
        </p>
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
  min-height: calc(100vh - 69px);
  display: grid;
  place-items: center;
  padding: 48px 24px;
  background: var(--app-bg);
  color: var(--app-text);
}

.reset-password-shell {
  width: min(960px, 100%);
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 40px;
  align-items: center;
}

.reset-password-intro {
  padding: 16px 0;
}

.reset-password-intro h1 {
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

.reset-password-form {
  padding: 32px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-soft);
}

.reset-password-form h2 {
  margin: 0 0 24px;
  font-size: 20px;
  font-weight: 600;
  color: var(--app-heading);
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

.reset-button {
  width: 100%;
  margin-top: 8px;
  border-radius: var(--radius-md);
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
  .reset-password-page {
    min-height: calc(100dvh - 108px);
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .reset-password-shell {
    grid-template-columns: 1fr;
    gap: 20px;
  }

  .reset-password-intro h1 {
    font-size: 26px;
  }

  .reset-password-form {
    padding: 20px 16px;
  }

  .reset-password-form :deep(.el-input__wrapper),
  .reset-button {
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
