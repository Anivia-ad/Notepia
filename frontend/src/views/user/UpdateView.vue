<template>
  <div class="update-view">
    <main class="update-container">
      <header class="update-header">
        <p class="header-kicker">个人中心 · 资料编辑</p>
        <h1 id="update-profile-title">修改个人信息</h1>
        <p class="header-subtitle">更新你的头像、昵称与个人简介</p>
      </header>

      <el-skeleton v-if="loading" :rows="6" animated class="update-skeleton" />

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
        label-position="top"
        aria-labelledby="update-profile-title"
        class="update-form"
        @submit.prevent="handleSubmit"
      >
        <!-- 头像上传区域 -->
        <div class="avatar-section">
          <div class="avatar-preview">
            <img v-if="avatarUrl" :src="avatarUrl" alt="用户头像" class="avatar-image" />
            <div v-else class="avatar-placeholder" aria-hidden="true">
              <el-icon><UserFilled /></el-icon>
            </div>
          </div>

          <div class="avatar-controls">
            <el-button
              class="upload-avatar-btn"
              native-type="button"
              plain
              @click="openFilePicker"
            >
              上传新头像
            </el-button>
            <input
              ref="avatarInputRef"
              type="file"
              accept="image/*"
              aria-label="选择头像图片"
              aria-describedby="avatar-upload-hint"
              class="avatar-input"
              @change="handleAvatarChange"
            />
            <p id="avatar-upload-hint" class="avatar-hint">
              支持 JPG、PNG 格式，建议尺寸 200×200 像素，大小不超过 2MB
            </p>
          </div>
        </div>

        <!-- 基本信息表单 -->
        <el-form-item label="昵称" prop="nickname">
          <el-input
            v-model="form.nickname"
            placeholder="请输入昵称"
            maxlength="50"
            show-word-limit
            autocomplete="nickname"
            enterkeyhint="next"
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
            resize="vertical"
          />
        </el-form-item>

        <!-- 提交按钮 -->
        <div class="form-actions">
          <el-button native-type="button" class="cancel-btn" @click="handleCancel">取消</el-button>
          <el-button
            type="primary"
            class="submit-btn"
            :loading="submitting"
            native-type="submit"
          >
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
  nickname: '',
  bio: '',
  avatar: undefined,
})

// 头像预览URL
const avatarUrl = ref<string>('')

const rules: FormRules<UpdateForm> = {
  nickname: [{ max: 50, message: '昵称长度不能超过50个字符', trigger: 'blur' }],
  bio: [{ max: 500, message: '个人简介长度不能超过500个字符', trigger: 'blur' }],
}

// 加载用户信息
async function loadUserInfo() {
  loading.value = true
  errorMessage.value = ''

  try {
    const profile = await getUserProfile()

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
      nickname: form.nickname.trim(),
      bio: form.bio.trim(),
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
  --pc-ink: #18211f;
  --pc-muted: #5b6a64;
  --pc-line: rgba(24, 33, 31, 0.1);
  --pc-paper: rgba(255, 255, 255, 0.94);
  --pc-wash: #eef5f1;
  --pc-accent: #167d68;
  --pc-accent-strong: #0f5f50;
  --el-color-primary: var(--pc-accent);
  --el-color-primary-light-3: #2a917c;
  --el-color-primary-light-5: #5cb09f;
  --el-color-primary-light-9: var(--pc-wash);
  --el-color-primary-dark-2: var(--pc-accent-strong);
  min-height: 100vh;
  padding: 32px 24px;
  color: var(--pc-ink);
  background:
    linear-gradient(90deg, rgba(24, 33, 31, 0.035) 1px, transparent 1px),
    linear-gradient(180deg, rgba(24, 33, 31, 0.035) 1px, transparent 1px),
    linear-gradient(135deg, #f7faf7 0%, #edf5f1 46%, #f8fbfb 100%);
  background-size:
    42px 42px,
    42px 42px,
    auto;
}

:global(html[data-theme='dark']) .update-view {
  --pc-ink: var(--app-heading);
  --pc-muted: var(--app-muted);
  --pc-line: var(--app-border);
  --pc-paper: var(--app-surface);
  --pc-wash: var(--app-surface-soft);
  --pc-accent: var(--app-accent);
  --pc-accent-strong: var(--app-accent-strong);
  background:
    radial-gradient(circle at 12% -10%, rgba(100, 210, 255, 0.16), transparent 30%),
    radial-gradient(circle at 92% 4%, rgba(94, 92, 230, 0.12), transparent 26%),
    linear-gradient(180deg, #2c2c2e 0%, var(--app-bg) 28%, #111113 100%);
}

.update-container {
  max-width: 720px;
  margin: 0 auto;
  padding: 36px 40px;
  background: var(--pc-paper);
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  box-shadow: 0 22px 50px rgba(24, 33, 31, 0.08);
}

:global(html[data-theme='dark']) .update-container {
  box-shadow:
    0 22px 58px rgba(0, 0, 0, 0.34),
    0 1px 0 rgba(255, 255, 255, 0.06) inset;
  backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
  -webkit-backdrop-filter: saturate(180%) blur(var(--app-backdrop-blur));
}

.update-header {
  margin-bottom: 32px;
  padding-bottom: 24px;
  border-bottom: 1px solid var(--pc-line);
}

.header-kicker {
  margin: 0 0 8px;
  color: var(--pc-accent-strong);
  font-size: 13px;
  font-weight: 700;
}

.update-header h1 {
  margin: 0 0 8px;
  color: var(--pc-ink);
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 32px;
  font-weight: 700;
  line-height: 1.15;
}

.header-subtitle {
  margin: 0;
  color: var(--pc-muted);
  font-size: 15px;
  line-height: 1.6;
}

.update-skeleton,
.update-alert {
  margin-top: 20px;
}

.update-form {
  width: 100%;
}

.update-form :deep(.el-form-item) {
  margin-bottom: 24px;
}

.update-form :deep(.el-form-item__label) {
  padding-bottom: 8px;
  color: var(--pc-ink);
  font-size: 14px;
  font-weight: 600;
}

.update-form :deep(.el-input__wrapper),
.update-form :deep(.el-textarea__inner) {
  border-radius: 8px;
}

/* 头像上传区域 */
.avatar-section {
  display: flex;
  align-items: center;
  gap: 24px;
  margin-bottom: 28px;
  padding: 20px;
  background: var(--pc-wash);
  border: 1px solid var(--pc-line);
  border-radius: 8px;
}

.avatar-preview {
  flex-shrink: 0;
}

.avatar-image {
  display: block;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid #ffffff;
  box-shadow: 0 12px 28px rgba(24, 33, 31, 0.14);
}

.avatar-placeholder {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--pc-accent) 0%, var(--pc-accent-strong) 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 3px solid #ffffff;
  box-shadow: 0 12px 28px rgba(24, 33, 31, 0.14);
}

.avatar-placeholder .el-icon {
  width: 44px;
  height: 44px;
  font-size: 44px;
  color: #ffffff;
}

.avatar-controls {
  flex: 1;
  min-width: 0;
}

.upload-avatar-btn {
  min-height: 36px;
  border-radius: 8px;
  color: var(--pc-accent-strong);
  border-color: rgba(22, 125, 104, 0.28);
  background: rgba(255, 255, 255, 0.85);
}

:global(html[data-theme='dark']) .upload-avatar-btn {
  color: var(--pc-accent-strong);
  border-color: var(--pc-line);
  background: var(--app-surface);
}

.avatar-input {
  position: absolute;
  clip-path: inset(50%);
  overflow: hidden;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  border: 0;
  white-space: nowrap;
}

.avatar-hint {
  margin: 10px 0 0;
  color: var(--pc-muted);
  font-size: 13px;
  line-height: 1.5;
}

/* 提交按钮 */
.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 32px;
  padding-top: 24px;
  border-top: 1px solid var(--pc-line);
}

.form-actions :deep(.el-button) {
  min-width: 112px;
  min-height: 42px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
}

.submit-btn:focus-visible,
.cancel-btn:focus-visible,
.upload-avatar-btn:focus-visible {
  outline: 2px solid var(--pc-accent);
  outline-offset: 2px;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .update-view {
    padding: 16px;
  }

  .update-container {
    padding: 24px 20px;
  }

  .update-header h1 {
    font-size: 26px;
  }

  .avatar-section {
    flex-direction: column;
    text-align: center;
    padding: 18px 16px;
  }

  .form-actions {
    flex-direction: column-reverse;
  }

  .form-actions :deep(.el-button) {
    width: 100%;
    margin-left: 0;
  }
}
</style>
