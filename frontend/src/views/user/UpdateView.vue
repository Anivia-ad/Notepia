<template>
  <main class="update-view">
    <div class="update-container">
      <header class="update-header">
        <h1 id="update-profile-title">修改个人信息</h1>
        <p class="header-subtitle">更新你的头像、昵称与个人简介</p>
      </header>

      <el-skeleton v-if="loading" :rows="6" animated class="update-skeleton" />

      <el-alert
        v-else-if="errorMessage"
        type="error"
        show-icon
        :closable="false"
        class="update-alert"
      >
        <template #title>
          <div class="alert-row">
            <span>{{ errorMessage }}</span>
            <el-button size="small" type="primary" plain @click="loadUserInfo">重新加载</el-button>
          </div>
        </template>
      </el-alert>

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
    </div>
  </main>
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

const avatarUrl = ref<string>('')

const rules: FormRules<UpdateForm> = {
  nickname: [{ max: 50, message: '昵称长度不能超过50个字符', trigger: 'blur' }],
  bio: [{ max: 500, message: '个人简介长度不能超过500个字符', trigger: 'blur' }],
}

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

function openFilePicker() {
  avatarInputRef.value?.click()
}

function handleAvatarChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file) return

  if (!file.type.startsWith('image/')) {
    ElMessage.error('请选择图片文件')
    return
  }

  if (file.size > 2 * 1024 * 1024) {
    ElMessage.error('图片大小不能超过2MB')
    return
  }

  form.avatar = file

  const reader = new FileReader()
  reader.onload = (e) => {
    avatarUrl.value = e.target?.result as string
  }
  reader.readAsDataURL(file)

  input.value = ''
}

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
    await router.push('/user/personal-center')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '更新失败，请重试')
  } finally {
    submitting.value = false
  }
}

function handleCancel() {
  void router.push('/user/personal-center')
}

onMounted(() => {
  void loadUserInfo()
})
</script>

<style scoped>
.update-view {
  padding: 32px 24px 64px;
  color: var(--app-text);
  background: var(--app-bg);
}

.update-container {
  width: min(720px, 100%);
  margin: 0 auto;
  padding: 32px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
}

.update-header {
  margin-bottom: 24px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--app-border-soft);
}

.update-header h1 {
  margin: 0;
  color: var(--app-heading);
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.22;
}

.header-subtitle {
  margin: 8px 0 0;
  color: var(--app-subtle);
  font-size: 15px;
  line-height: 1.65;
}

.update-skeleton,
.update-alert {
  margin-top: 20px;
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.update-form {
  width: 100%;
}

.update-form :deep(.el-form-item) {
  margin-bottom: 20px;
}

.update-form :deep(.el-form-item__label) {
  padding-bottom: 6px;
  color: var(--app-heading);
  font-size: 14px;
  font-weight: 600;
}

.avatar-section {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-bottom: 24px;
  padding: 16px;
  background: var(--app-surface-soft);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--radius-md);
}

.avatar-preview {
  flex-shrink: 0;
}

.avatar-image {
  display: block;
  width: 80px;
  height: 80px;
  border-radius: var(--radius-full);
  object-fit: cover;
  border: 2px solid var(--app-border);
}

.avatar-placeholder {
  width: 80px;
  height: 80px;
  border-radius: var(--radius-full);
  background: var(--app-brand-fill);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--app-border);
}

.avatar-placeholder .el-icon {
  font-size: 36px;
  color: var(--app-on-brand);
}

.avatar-controls {
  flex: 1;
  min-width: 0;
}

.upload-avatar-btn {
  min-height: 36px;
  border-radius: var(--radius-md);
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
  margin: 8px 0 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.5;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 28px;
  padding-top: 20px;
  border-top: 1px solid var(--app-border-soft);
}

.form-actions :deep(.el-button) {
  min-width: 108px;
  min-height: 40px;
  border-radius: var(--radius-md);
}

@media (max-width: 767px) {
  .update-view {
    padding: 20px 16px calc(48px + var(--safe-area-bottom));
  }

  .update-container {
    padding: 20px 16px;
  }

  .update-header h1 {
    font-size: 26px;
  }

  .avatar-section {
    flex-direction: column;
    text-align: center;
    padding: 16px;
  }

  .upload-avatar-btn,
  .update-form :deep(.el-input__wrapper),
  .alert-row :deep(.el-button) {
    min-height: var(--touch-target-min);
  }

  .form-actions {
    flex-direction: column-reverse;
    padding-bottom: var(--safe-area-bottom);
  }

  .form-actions :deep(.el-button) {
    width: 100%;
    min-height: var(--touch-target-min);
    margin-left: 0;
  }
}
</style>
