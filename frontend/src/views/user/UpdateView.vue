<template>
  <div class="update-view">
    <main class="update-container">
      <header class="update-header">
        <h1>修改个人信息</h1>
        <p class="header-subtitle">更新你的账号信息和偏好设置</p>
      </header>

      <el-skeleton v-if="loading" :rows="8" animated class="update-skeleton" />

      <el-alert
        v-else-if="errorMessage"
        :title="errorMessage"
        type="error"
        show-icon
        :closable="false"
        class="update-alert"
      />

      <el-form
        v-else
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="100px"
        class="update-form"
        @submit.prevent="handleSubmit"
      >
        <!-- 头像上传区域 -->
        <div class="avatar-section">
          <div class="avatar-preview">
            <img v-if="avatarUrl" :src="avatarUrl" alt="用户头像" class="avatar-image" />
            <div v-else class="avatar-placeholder">
              <el-icon><UserFilled /></el-icon>
            </div>
          </div>

          <div class="avatar-controls">
            <el-button type="primary" plain size="small" @click="openFilePicker">
              上传新头像
            </el-button>
            <input
              ref="avatarInputRef"
              type="file"
              accept="image/*"
              class="avatar-input"
              @change="handleAvatarChange"
            />
            <p class="avatar-hint">支持 JPG、PNG 格式，建议尺寸 200×200 像素</p>
          </div>
        </div>

        <!-- 基本信息表单 -->
        <el-form-item label="账号" prop="username">
          <el-input
            v-model="form.username"
            placeholder="请输入账号"
            maxlength="50"
            show-word-limit
            :disabled="true"
          />
          <p class="form-hint">账号创建后不可修改</p>
        </el-form-item>

        <el-form-item label="昵称" prop="nickname">
          <el-input
            v-model="form.nickname"
            placeholder="请输入昵称"
            maxlength="50"
            show-word-limit
          />
        </el-form-item>

        <el-form-item label="个人简介" prop="bio">
          <el-input
            v-model="form.bio"
            type="textarea"
            placeholder="介绍一下你自己..."
            :rows="4"
            maxlength="500"
            show-word-limit
            resize="none"
          />
        </el-form-item>

        <!-- 提交按钮 -->
        <div class="form-actions">
          <el-button @click="handleCancel">取消</el-button>
          <el-button type="primary" :loading="submitting" native-type="submit">
            保存修改
          </el-button>
        </div>
      </el-form>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { UserFilled } from '@element-plus/icons-vue'
import { getUserProfile, updateUserProfile } from '@/api/user'
import type { UpdateUserRequest } from '@/types/user'

interface UpdateForm {
  username: string
  email: string
  nickname: string
  bio: string
  avatar?: File
}

const router = useRouter()
const formRef = ref<FormInstance>()
const avatarInputRef = ref<HTMLInputElement>()

const loading = ref(false)
const submitting = ref(false)
const errorMessage = ref('')

const form = reactive<UpdateForm>({
  username: '',
  email: '',
  nickname: '',
  bio: '',
  avatar: undefined,
})

// 头像预览URL
const avatarUrl = ref<string>('')

const rules: FormRules<UpdateForm> = {
  username: [
    { required: true, message: '请输入账号', trigger: 'blur' },
    { min: 3, max: 50, message: '账号长度应为3到50个字符', trigger: 'blur' },
  ],
  nickname: [{ max: 50, message: '昵称长度不能超过50个字符', trigger: 'blur' }],
  bio: [{ max: 500, message: '个人简介长度不能超过500个字符', trigger: 'blur' }],
}

// 加载用户信息
async function loadUserInfo() {
  loading.value = true
  errorMessage.value = ''

  try {
    const profile = await getUserProfile()

    form.username = profile.username
    form.email = profile.email
    form.nickname = profile.nickname || ''
    form.bio = profile.bio || ''

    if (profile.avatar) {
      avatarUrl.value = profile.avatar
    }
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '加载用户信息失败'
  } finally {
    loading.value = false
  }
}

// 处理头像文件选择
function openFilePicker() {
  avatarInputRef.value?.click()
}

function handleAvatarChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file) return

  // 验证文件类型
  if (!file.type.startsWith('image/')) {
    ElMessage.error('请选择图片文件')
    return
  }

  // 验证文件大小（2MB）
  if (file.size > 2 * 1024 * 1024) {
    ElMessage.error('图片大小不能超过2MB')
    return
  }

  form.avatar = file

  // 创建预览URL
  const reader = new FileReader()
  reader.onload = (e) => {
    avatarUrl.value = e.target?.result as string
  }
  reader.readAsDataURL(file)

  // 清空input，允许重复选择同一文件
  input.value = ''
}

// 处理表单提交
async function handleSubmit() {
  if (!formRef.value) return

  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  submitting.value = true

  try {
    const updateData: UpdateUserRequest = {
      nickname: form.nickname || undefined,
      bio: form.bio || undefined,
    }

    await updateUserProfile(updateData)

    ElMessage.success('个人信息更新成功')

    // 返回个人中心
    await router.push('/user/personal-center')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '更新失败，请重试')
  } finally {
    submitting.value = false
  }
}

// 取消修改
function handleCancel() {
  router.push('/user/personal-center')
}

onMounted(() => {
  void loadUserInfo()
})
</script>

<style scoped>
.update-view {
  min-height: 100vh;
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
  padding: 20px;
}

.update-container {
  max-width: 800px;
  margin: 0 auto;
  padding: 40px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
}

.update-header {
  text-align: center;
  margin-bottom: 40px;
}

.update-header h1 {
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

.update-skeleton {
  margin-top: 20px;
}

.update-alert {
  margin-top: 20px;
}

.update-form {
  max-width: 600px;
  margin: 0 auto;
}

/* 头像上传区域 */
.avatar-section {
  display: flex;
  align-items: center;
  gap: 24px;
  margin-bottom: 32px;
  padding-bottom: 24px;
  border-bottom: 1px solid #e8e8e8;
}

.avatar-preview {
  flex-shrink: 0;
}

.avatar-image {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  object-fit: cover;
  border: 4px solid #f0f0f0;
}

.avatar-placeholder {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 4px solid #f0f0f0;
}

.avatar-placeholder .el-icon {
  width: 60px;
  height: 60px;
  color: white;
}

.avatar-controls {
  flex: 1;
}

.avatar-input {
  display: none;
}

.avatar-hint {
  margin: 8px 0 0;
  color: #8c8c8c;
  font-size: 13px;
}

/* 表单提示文字 */
.form-hint {
  margin: 6px 0 0;
  color: #8c8c8c;
  font-size: 12px;
  line-height: 1.4;
}

/* 分区标题 */
.section-divider {
  margin: 40px 0 20px;
  padding-bottom: 12px;
  border-bottom: 2px solid #f0f0f0;
}

.section-divider h3 {
  margin: 0;
  color: #172026;
  font-size: 18px;
  font-weight: 600;
}

/* 提交按钮 */
.form-actions {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 40px;
  padding-top: 24px;
  border-top: 1px solid #e8e8e8;
}

.form-actions .el-button {
  min-width: 120px;
  height: 40px;
  font-size: 15px;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .update-container {
    padding: 24px 20px;
    margin: 0 16px;
  }

  .update-header h1 {
    font-size: 24px;
  }

  .avatar-section {
    flex-direction: column;
    text-align: center;
  }

  .form-actions {
    flex-direction: column;
  }

  .form-actions .el-button {
    width: 100%;
  }
}

@media (max-width: 480px) {
  .update-container {
    padding: 20px 16px;
    margin: 0 12px;
  }

  .avatar-image,
  .avatar-placeholder {
    width: 100px;
    height: 100px;
  }
}
</style>
