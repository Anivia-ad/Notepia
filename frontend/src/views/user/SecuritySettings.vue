<template>
  <main class="security-settings-view">
    <div class="security-container">
      <header class="security-header">
        <h1>安全设置</h1>
        <p class="header-subtitle">管理你的账号安全和隐私保护</p>
      </header>

      <el-skeleton v-if="loading" :rows="6" animated class="security-skeleton" />

      <el-alert
        v-else-if="errorMessage"
        type="error"
        show-icon
        :closable="false"
        class="security-alert"
      >
        <template #title>
          <div class="alert-row">
            <span>{{ errorMessage }}</span>
            <el-button size="small" type="primary" plain @click="loadUserInfo">重新加载</el-button>
          </div>
        </template>
      </el-alert>

      <div v-else class="security-content">
        <el-card class="security-card" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon class="card-icon" aria-hidden="true"><Lock /></el-icon>
              <span>修改密码</span>
            </div>
          </template>

          <el-form
            ref="passwordFormRef"
            :model="passwordForm"
            :rules="passwordRules"
            label-width="100px"
            class="password-form"
            @submit.prevent="handlePasswordChange"
          >
            <el-form-item label="当前密码" prop="oldPassword">
              <el-input
                v-model="passwordForm.oldPassword"
                placeholder="请输入当前密码"
                type="password"
                show-password
                maxlength="50"
              />
            </el-form-item>

            <el-form-item label="新密码" prop="newPassword">
              <el-input
                v-model="passwordForm.newPassword"
                placeholder="请输入新密码（6-50位）"
                type="password"
                show-password
                maxlength="50"
              />
              <p class="form-hint">密码长度应为6到50个字符，建议包含字母和数字</p>
            </el-form-item>

            <el-form-item label="确认密码" prop="confirmPassword">
              <el-input
                v-model="passwordForm.confirmPassword"
                placeholder="请再次输入新密码"
                type="password"
                show-password
                maxlength="50"
              />
            </el-form-item>

            <el-form-item label="邮箱验证">
              <div class="email-verification-group">
                <div class="verification-email">{{ userInfo.email || '未绑定邮箱' }}</div>
                <el-button
                  type="primary"
                  plain
                  :loading="sendingCode"
                  :disabled="sendDisabled"
                  @click="handleSendCode"
                >
                  {{ buttonText }}
                </el-button>
              </div>
            </el-form-item>

            <el-form-item label="验证码" prop="verificationCode">
              <el-input
                v-model="passwordForm.verificationCode"
                placeholder="请输入6位验证码"
                maxlength="6"
                class="verification-code-input"
              />
              <p v-if="codeSent" class="form-hint">验证码已发送至你的邮箱，有效期5分钟</p>
            </el-form-item>

            <el-form-item>
              <el-button @click="resetPasswordForm">重置</el-button>
              <el-button type="primary" :loading="changingPassword" native-type="submit">
                确认修改
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card class="security-card" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon class="card-icon" aria-hidden="true"><Key /></el-icon>
              <span>账号安全信息</span>
            </div>
          </template>

          <div class="security-info">
            <div class="info-item">
              <div class="info-label">
                <el-icon aria-hidden="true"><User /></el-icon>
                <span>用户名</span>
              </div>
              <div class="info-value">{{ userInfo.username }}</div>
            </div>

            <div class="info-item">
              <div class="info-label">
                <el-icon aria-hidden="true"><Message /></el-icon>
                <span>绑定邮箱</span>
              </div>
              <div class="info-value">
                {{ userInfo.email || '暂未绑定' }}
                <el-tag v-if="userInfo.email" size="small" type="success">已验证</el-tag>
              </div>
            </div>

            <div class="info-item">
              <div class="info-label">
                <el-icon aria-hidden="true"><Clock /></el-icon>
                <span>注册时间</span>
              </div>
              <div class="info-value tabular-nums">
                {{ formatDate(userInfo.createTime) || '暂未提供' }}
              </div>
            </div>

            <div class="info-item">
              <div class="info-label">
                <el-icon aria-hidden="true"><Key /></el-icon>
                <span>最后登录</span>
              </div>
              <div class="info-value tabular-nums">
                {{ formatDate(userInfo.lastLoginTime) || '暂未提供' }}
              </div>
            </div>
          </div>
        </el-card>

        <el-card class="security-card danger-zone" shadow="never">
          <template #header>
            <div class="card-header danger-header">
              <el-icon class="card-icon" aria-hidden="true"><WarningFilled /></el-icon>
              <span>危险操作</span>
            </div>
          </template>

          <div class="danger-actions">
            <div class="danger-item">
              <div class="danger-info">
                <h4>注销账号</h4>
                <p>注销后，你的所有数据将被永久删除，此操作不可恢复</p>
              </div>
              <el-button type="danger" plain @click="showDeleteConfirm">申请注销</el-button>
            </div>
          </div>
        </el-card>
      </div>
    </div>

    <el-dialog
      v-model="deleteDialogVisible"
      title="警告：注销账号"
      :width="isMobile ? 'calc(100vw - 32px)' : '500px'"
      align-center
    >
      <el-alert
        title="此操作将永久删除你的账号和所有相关数据"
        type="error"
        :closable="false"
        show-icon
        class="delete-warning"
      />
      <p class="delete-confirm-text">请输入你的密码以确认注销操作：</p>
      <el-input
        v-model="deletePassword"
        placeholder="请输入密码"
        type="password"
        show-password
      />
      <template #footer>
        <el-button @click="deleteDialogVisible = false">取消</el-button>
        <el-button type="danger" :loading="deleting" @click="confirmDelete">确认注销</el-button>
      </template>
    </el-dialog>
  </main>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Lock, Key, User, Message, Clock, WarningFilled } from '@element-plus/icons-vue'
import { getUserProfile, deleteAccount, updateUserProfile } from '@/api/user'
import { useVerificationCode } from '@/composables/useVerificationCode'
import { useMobileViewport } from '@/composables/useMobileViewport'
import type { UserProfile } from '@/types/user'
import { useAuthStore } from '@/stores/auth'
import { createVerificationCodeRules, type FormFieldValidator } from '@/utils/validation'

const authStore = useAuthStore()
const { isMobile } = useMobileViewport()

interface PasswordForm {
  oldPassword: string
  newPassword: string
  confirmPassword: string
  verificationCode: string
}

const router = useRouter()
const passwordFormRef = ref<FormInstance>()

const loading = ref(false)
const changingPassword = ref(false)
const deleting = ref(false)
const errorMessage = ref('')
const deleteDialogVisible = ref(false)
const deletePassword = ref('')

const userInfo = reactive<UserProfile & { createTime?: string; lastLoginTime?: string }>({
  userId: 0,
  username: '',
  email: '',
  avatar: '',
  nickname: '',
  bio: '',
  role: 0,
  createTime: '',
  lastLoginTime: '',
})

const passwordForm = reactive<PasswordForm>({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
  verificationCode: '',
})

const {
  sendingCode,
  codeSent,
  sendDisabled,
  buttonText,
  sendCode: handleSendCode,
  reset: resetVerification,
} = useVerificationCode({
  purpose: 'PASSWORD_CHANGE',
  getEmail: () => userInfo.email || '',
  missingEmailMessage: '当前账号未绑定邮箱',
})

const validatePasswordConfirmation: FormFieldValidator = (_rule, value, callback) => {
  if (passwordForm.newPassword && value !== passwordForm.newPassword) {
    callback(new Error('两次输入的密码不一致'))
  } else {
    callback()
  }
}

const passwordRules: FormRules<PasswordForm> = {
  oldPassword: [{ required: true, message: '请输入当前密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, max: 50, message: '密码长度应为6到50个字符', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    { validator: validatePasswordConfirmation, trigger: 'blur' },
  ],
  verificationCode: createVerificationCodeRules(),
}

async function loadUserInfo() {
  loading.value = true
  errorMessage.value = ''

  try {
    const profile = await getUserProfile()

    Object.assign(userInfo, {
      userId: profile.userId,
      username: profile.username,
      email: profile.email || '',
      avatar: profile.avatar || '',
      nickname: profile.nickname || '',
      bio: profile.bio || '',
      role: profile.role,
      createTime: '',
      lastLoginTime: '',
    })
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '加载用户信息失败'
  } finally {
    loading.value = false
  }
}

async function handlePasswordChange() {
  if (!passwordFormRef.value) return

  const valid = await passwordFormRef.value.validate().catch(() => false)
  if (!valid) return

  changingPassword.value = true

  try {
    await updateUserProfile({
      oldPassword: passwordForm.oldPassword,
      newPassword: passwordForm.newPassword,
      verificationCode: passwordForm.verificationCode,
    })

    ElMessage.success('密码修改成功，请重新登录')
    resetPasswordForm()
    authStore.clearLoginUser()

    setTimeout(() => {
      void router.push('/login')
    }, 1500)
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '密码修改失败，请重试')
  } finally {
    changingPassword.value = false
  }
}

function resetPasswordForm() {
  passwordForm.oldPassword = ''
  passwordForm.newPassword = ''
  passwordForm.confirmPassword = ''
  passwordForm.verificationCode = ''
  resetVerification()
  passwordFormRef.value?.clearValidate()
}

function showDeleteConfirm() {
  deletePassword.value = ''
  deleteDialogVisible.value = true
}

async function confirmDelete() {
  if (!deletePassword.value) {
    ElMessage.error('请输入密码')
    return
  }

  deleting.value = true

  try {
    await deleteAccount(deletePassword.value)

    ElMessage.success('账号已成功注销')
    deleteDialogVisible.value = false

    authStore.clearLoginUser()

    setTimeout(() => {
      void router.push('/')
    }, 1000)
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '注销失败，请重试')
  } finally {
    deleting.value = false
  }
}

function formatDate(dateString?: string): string {
  if (!dateString) return ''
  const date = new Date(dateString)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

onMounted(() => {
  void loadUserInfo()
})
</script>

<style scoped>
.security-settings-view {
  background: var(--app-bg);
  padding: 32px 24px 64px;
  color: var(--app-text);
}

.security-container {
  width: min(900px, 100%);
  margin: 0 auto;
  padding: 32px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
}

.security-header {
  margin-bottom: 28px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--app-border-soft);
}

.security-header h1 {
  margin: 0 0 8px;
  color: var(--app-heading);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.22;
}

.header-subtitle {
  margin: 0;
  color: var(--app-subtle);
  font-size: 15px;
}

.security-skeleton,
.security-alert {
  margin-top: 20px;
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.security-content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.security-card {
  border-radius: var(--radius-md);
  border-color: var(--app-border);
  transition: border-color 180ms var(--ease-out);
}

.security-card:hover {
  border-color: var(--app-brand);
}

.card-header {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  font-weight: 600;
  color: var(--app-heading);
}

.card-icon {
  font-size: 20px;
  color: var(--app-brand);
}

.danger-header .card-icon {
  color: var(--app-danger);
}

.password-form {
  max-width: 600px;
}

.form-hint {
  margin: 6px 0 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

.email-verification-group {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
}

.verification-email {
  flex: 1;
  min-width: 0;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface-soft);
  color: var(--app-text);
  line-height: 36px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.verification-code-input {
  width: 200px;
}

.security-info {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.info-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: var(--app-surface-soft);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--radius-md);
  transition: background-color 160ms var(--ease-out);
}

.info-label {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--app-subtle);
  font-size: 14px;
  font-weight: 500;
}

.info-label .el-icon {
  font-size: 18px;
  color: var(--app-brand);
}

.info-value {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: var(--app-heading);
  font-size: 14px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.danger-zone {
  border-color: var(--app-danger);
}

.danger-zone:hover {
  border-color: var(--app-danger);
}

.danger-zone :deep(.el-card__header) {
  background: var(--app-danger-soft);
  border-bottom-color: var(--app-border-soft);
}

.danger-actions {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.danger-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 16px;
  background: var(--app-danger-soft);
  border-radius: var(--radius-md);
  border-left: 4px solid var(--app-danger);
}

.danger-info h4 {
  margin: 0 0 6px;
  color: var(--app-danger);
  font-size: 15px;
  font-weight: 600;
}

.danger-info p {
  margin: 0;
  color: var(--app-subtle);
  font-size: 13px;
  line-height: 1.5;
}

.delete-warning {
  margin-bottom: 16px;
}

.delete-confirm-text {
  margin: 16px 0;
  color: var(--app-heading);
  font-size: 14px;
  font-weight: 500;
}

@media (max-width: 767px) {
  .security-settings-view {
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .security-container {
    padding: 20px 16px;
  }

  .security-header h1 {
    font-size: 26px;
  }

  .password-form :deep(.el-form-item) {
    flex-direction: column;
  }

  .password-form :deep(.el-form-item__label) {
    width: auto !important;
    text-align: left;
    justify-content: flex-start;
  }

  .password-form :deep(.el-input__wrapper),
  .password-form :deep(.el-button),
  .alert-row :deep(.el-button) {
    min-height: var(--touch-target-min);
  }

  .email-verification-group {
    flex-direction: column;
    align-items: stretch;
  }

  .verification-code-input {
    width: 100%;
  }

  .info-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .danger-item {
    flex-direction: column;
    align-items: flex-start;
  }

  .danger-item .el-button {
    width: 100%;
    min-height: var(--touch-target-min);
  }
}
</style>
