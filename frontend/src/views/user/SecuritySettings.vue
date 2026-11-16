<template>
  <div class="security-settings-view">
    <main class="security-container">
      <header class="security-header">
        <h1>安全设置</h1>
        <p class="header-subtitle">管理你的账号安全和隐私保护</p>
      </header>

      <el-skeleton v-if="loading" :rows="6" animated class="security-skeleton" />

      <el-alert
        v-else-if="errorMessage"
        :title="errorMessage"
        type="error"
        show-icon
        :closable="false"
        class="security-alert"
      />

      <div v-else class="security-content">
        <!-- 修改密码卡片 -->
        <el-card class="security-card" shadow="hover">
          <template #header>
            <div class="card-header">
              <el-icon class="card-icon"><Lock /></el-icon>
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
                  :disabled="codeSent && countdown > 0"
                  @click="handleSendCode"
                >
                  {{ codeSent && countdown > 0 ? `${countdown}秒后重试` : '发送验证码' }}
                </el-button>
              </div>
            </el-form-item>

            <el-form-item label="验证码" prop="verificationCode">
              <el-input
                v-model="passwordForm.verificationCode"
                placeholder="请输入6位验证码"
                maxlength="6"
                style="width: 200px"
              />
              <p v-if="codeSent" class="form-hint">验证码已发送至你的邮箱，有效期5分钟</p>
            </el-form-item>

            <el-form-item>
              <el-button @click="resetPasswordForm">重置</el-button>
              <el-button
                type="primary"
                :loading="changingPassword"
                native-type="submit"
              >
                确认修改
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 账号安全信息卡片 -->
        <el-card class="security-card" shadow="hover">
          <template #header>
            <div class="card-header">
              <el-icon class="card-icon"><Key /></el-icon>
              <span>账号安全信息</span>
            </div>
          </template>

          <div class="security-info">
            <div class="info-item">
              <div class="info-label">
                <el-icon><User /></el-icon>
                <span>用户名</span>
              </div>
              <div class="info-value">{{ userInfo.username }}</div>
            </div>

            <div class="info-item">
              <div class="info-label">
                <el-icon><Message /></el-icon>
                <span>绑定邮箱</span>
              </div>
              <div class="info-value">
                {{ userInfo.email }}
                <el-tag size="small" type="success">已验证</el-tag>
              </div>
            </div>

            <div class="info-item">
              <div class="info-label">
                <el-icon><Clock /></el-icon>
                <span>注册时间</span>
              </div>
              <div class="info-value">{{ formatDate(userInfo.createTime) || '暂未提供' }}</div>
            </div>

            <div class="info-item">
              <div class="info-label">
                <el-icon><Key /></el-icon>
                <span>最后登录</span>
              </div>
              <div class="info-value">{{ formatDate(userInfo.lastLoginTime) || '暂未提供' }}</div>
            </div>
          </div>
        </el-card>

        <!-- 危险操作区域 -->
        <el-card class="security-card danger-zone" shadow="hover">
          <template #header>
            <div class="card-header danger-header">
              <el-icon class="card-icon"><WarningFilled /></el-icon>
              <span>危险操作</span>
            </div>
          </template>

          <div class="danger-actions">
            <div class="danger-item">
              <div class="danger-info">
                <h4>注销账号</h4>
                <p>注销后，你的所有数据将被永久删除，此操作不可恢复</p>
              </div>
              <el-button type="danger" plain @click="showDeleteConfirm">
                申请注销
              </el-button>
            </div>
          </div>
        </el-card>
      </div>
    </main>

    <!-- 注销确认对话框 -->
    <el-dialog
      v-model="deleteDialogVisible"
      title="警告：注销账号"
      width="500px"
      align-center
    >
      <el-alert
        title="此操作将永久删除你的账号和所有相关数据"
        type="error"
        :closable="false"
        show-icon
        class="delete-warning"
      />
      <p class="delete-confirm-text">
        请输入你的密码以确认注销操作：
      </p>
      <el-input
        v-model="deletePassword"
        placeholder="请输入密码"
        type="password"
        show-password
      />
      <template #footer>
        <el-button @click="deleteDialogVisible = false">取消</el-button>
        <el-button type="danger" :loading="deleting" @click="confirmDelete">
          确认注销
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import {
  Lock,
  Key,
  User,
  Message,
  Clock,
  WarningFilled
} from '@element-plus/icons-vue'
import { getUserProfile, sendVerificationCode, deleteAccount, updateUserProfile } from '@/api/user'
import type { UserProfile } from '@/types/user'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

interface PasswordForm {
  oldPassword: string
  newPassword: string
  confirmPassword: string
  verificationCode: string
}

type FormFieldValidator = (_rule: unknown, value: string, callback: (error?: Error) => void) => void

const router = useRouter()
const passwordFormRef = ref<FormInstance>()

const loading = ref(false)
const changingPassword = ref(false)
const deleting = ref(false)
const errorMessage = ref('')
const deleteDialogVisible = ref(false)
const deletePassword = ref('')
const sendingCode = ref(false)
const codeSent = ref(false)
const countdown = ref(0)

const userInfo = reactive<UserProfile & { createTime?: string; lastLoginTime?: string }>({
  userId: 0,
  username: '',
  email: '',
  avatar: '',
  nickname: '',
  bio: '',
  role: 0,
  createTime: '',
  lastLoginTime: ''
})

const passwordForm = reactive<PasswordForm>({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
  verificationCode: ''
})

// 表单验证规则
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
  if (passwordForm.newPassword && value !== passwordForm.newPassword) {
    callback(new Error('两次输入的密码不一致'))
  } else {
    callback()
  }
}

const passwordRules: FormRules<PasswordForm> = {
  oldPassword: [
    { required: true, message: '请输入当前密码', trigger: 'blur' }
  ],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, max: 50, message: '密码长度应为6到50个字符', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    { validator: validatePasswordConfirmation, trigger: 'blur' }
  ],
  verificationCode: [
    { required: true, message: '请输入验证码', trigger: 'blur' },
    { validator: validateVerificationCode, trigger: 'blur' }
  ]
}

// 加载用户信息
async function loadUserInfo() {
  loading.value = true
  errorMessage.value = ''
  
  try {
    const profile = await getUserProfile()
    
    Object.assign(userInfo, {
      userId: profile.userId,
      username: profile.username,
      email: profile.email,
      avatar: profile.avatar || '',
      nickname: profile.nickname || '',
      bio: profile.bio || '',
      role: profile.role,
      createTime: '',
      lastLoginTime: ''
    })
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '加载用户信息失败'
  } finally {
    loading.value = false
  }
}

// 发送验证码
async function handleSendCode() {
  if (!userInfo.email) {
    ElMessage.error('当前账号未绑定邮箱')
    return
  }

  sendingCode.value = true
  try {
    await sendVerificationCode('PASSWORD_CHANGE')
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

// 修改密码
async function handlePasswordChange() {
  if (!passwordFormRef.value) return
  
  const valid = await passwordFormRef.value.validate().catch(() => false)
  if (!valid) return

  changingPassword.value = true
  
  try {
    await updateUserProfile({
      oldPassword: passwordForm.oldPassword,
      newPassword: passwordForm.newPassword,
      verificationCode: passwordForm.verificationCode
    })
    
    ElMessage.success('密码修改成功，请重新登录')
    resetPasswordForm()
    authStore.clearLoginUser()
    
    // 跳转到登录页
    setTimeout(() => {
      router.push('/login')
    }, 1500)
    
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '密码修改失败，请重试')
  } finally {
    changingPassword.value = false
  }
}

// 重置密码表单
function resetPasswordForm() {
  passwordForm.oldPassword = ''
  passwordForm.newPassword = ''
  passwordForm.confirmPassword = ''
  passwordForm.verificationCode = ''
  codeSent.value = false
  countdown.value = 0
  passwordFormRef.value?.clearValidate()
}

// 显示注销确认对话框
function showDeleteConfirm() {
  deletePassword.value = ''
  deleteDialogVisible.value = true
}

// 确认注销
async function confirmDelete() {
  if (!deletePassword.value) {
    ElMessage.error('请输入密码')
    return
  }
  
  deleting.value = true
  
  try {
    // 调用注销账号的API
    await deleteAccount(deletePassword.value)
    
    ElMessage.success('账号已成功注销')
    deleteDialogVisible.value = false
    
    // 清除登录状态
    authStore.clearLoginUser()
    
    // 跳转到首页（未登录状态）
    setTimeout(() => {
      router.push('/')
    }, 1000)
    
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '注销失败，请重试')
  } finally {
    deleting.value = false
  }
}

// 格式化日期
function formatDate(dateString?: string): string {
  if (!dateString) return ''
  const date = new Date(dateString)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

onMounted(() => {
  void loadUserInfo()
})
</script>

<style scoped>
.security-settings-view {
  min-height: 100vh;
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
  padding: 20px;
}

.security-container {
  max-width: 900px;
  margin: 0 auto;
  padding: 40px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
}

.security-header {
  text-align: center;
  margin-bottom: 40px;
}

.security-header h1 {
  margin: 0 0 12px;
  color: #172026;
  font-size: 32px;
  font-weight: 600;
}

.header-subtitle {
  margin: 0;
  color: #5f6b76;
  font-size: 16px;
}

.security-skeleton {
  margin-top: 20px;
}

.security-alert {
  margin-top: 20px;
}

.security-content {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.security-card {
  border-radius: 8px;
  transition: all 0.3s ease;
}

.security-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.card-header {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 18px;
  font-weight: 600;
  color: #172026;
}

.card-icon {
  font-size: 22px;
  color: #167d68;
}

.danger-header .card-icon {
  color: #c44444;
}

/* 密码表单 */
.password-form {
  max-width: 600px;
  margin: 0 auto;
}

.form-hint {
  margin: 6px 0 0;
  color: #8c8c8c;
  font-size: 12px;
  line-height: 1.4;
}

/* 邮箱验证组 */
.email-verification-group {
  display: flex;
  align-items: center;
  width: 100%;
}

.verification-email {
  flex: 1;
  min-height: 32px;
  margin-right: 12px;
  padding: 0 11px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  line-height: 32px;
}

/* 安全信息 */
.security-info {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.info-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: #f8f9fa;
  border-radius: 6px;
  transition: background 0.2s;
}

.info-item:hover {
  background: #eef0f2;
}

.info-label {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #5f6b76;
  font-size: 14px;
  font-weight: 500;
}

.info-label .el-icon {
  font-size: 18px;
  color: #167d68;
}

.info-value {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #172026;
  font-size: 14px;
  font-weight: 600;
}

/* 危险操作区域 */
.danger-zone {
  border: 2px solid #ffebee;
}

.danger-zone :deep(.el-card__header) {
  background: #ffebee;
  border-bottom: 1px solid #ffcdd2;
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
  padding: 16px;
  background: #fff5f5;
  border-radius: 6px;
  border-left: 4px solid #c44444;
}

.danger-info h4 {
  margin: 0 0 6px;
  color: #c44444;
  font-size: 16px;
  font-weight: 600;
}

.danger-info p {
  margin: 0;
  color: #666;
  font-size: 13px;
  line-height: 1.5;
}

/* 注销对话框 */
.delete-warning {
  margin-bottom: 16px;
}

.delete-confirm-text {
  margin: 16px 0;
  color: #172026;
  font-size: 14px;
  font-weight: 500;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .security-container {
    padding: 24px 20px;
    margin: 0 16px;
  }
  
  .security-header h1 {
    font-size: 24px;
  }
  
  .info-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  
  .danger-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }
  
  .danger-item .el-button {
    width: 100%;
  }
}

@media (max-width: 480px) {
  .security-container {
    padding: 20px 16px;
    margin: 0 12px;
  }
  
  .password-form {
    max-width: 100%;
  }
}
</style>
