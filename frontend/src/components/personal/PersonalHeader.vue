<template>
  <header class="user-header">
    <div class="user-info">
      <div class="avatar-container">
        <el-avatar :size="100" :src="userInfo.avatar" />
        <el-button size="small" class="edit-avatar" @click="$emit('edit-avatar')">编辑头像</el-button>
      </div>
      <div class="user-details">
        <p class="profile-kicker">个人中心</p>
        <h1 class="nickname">{{ displayName }}</h1>
        <p v-if="displayBio" class="profile-bio">{{ displayBio }}</p>
        <div class="profile-stats">
          <span>{{ roleLabel }}</span>
          <span>笔记 {{ userStats.totalNotes }}</span>
          <span>阅读 {{ formatCompactNumber(userStats.totalViews) }}</span>
        </div>
      </div>
    </div>
    <div class="header-actions">
      <el-button :icon="Lock" @click="handleSecuritySettings">安全设置</el-button>
      <el-button type="primary" :icon="Edit" @click="$emit('edit-profile')">修改个人信息</el-button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Edit, Lock } from '@element-plus/icons-vue'
import type { UserProfile, UserStats } from '@/types/user'
import { formatCompactNumber } from '@/utils/format'
import { useRouter } from 'vue-router'

const router = useRouter()

const props = defineProps<{
  roleLabel: string
  userInfo: UserProfile
  userStats: UserStats
}>()

const displayName = computed(() => props.userInfo.nickname?.trim() || props.userInfo.username)
const displayBio = computed(() => props.userInfo.bio?.trim() ?? '')

const emit = defineEmits<{
  'edit-avatar': []
  'edit-profile': []
  'security-settings': []
}>()

const handleSecuritySettings = () => {
  console.log('PersonalHeader: 点击了安全设置按钮')
  emit('security-settings')
  // 直接跳转作为备用方案
  router.push('/user/security')
}
</script>

<style scoped>
.user-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 24px;
  min-height: 210px;
  padding: 28px;
  overflow: hidden;
  color: var(--pc-ink);
  background:
    linear-gradient(112deg, rgba(255, 255, 255, 0.94) 0%, rgba(238, 245, 241, 0.96) 58%, rgba(246, 239, 220, 0.88) 100%);
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  box-shadow: 0 22px 50px rgba(24, 33, 31, 0.09);
}

.user-info {
  display: flex;
  align-items: center;
  gap: 24px;
  min-width: 0;
}

.avatar-container {
  position: relative;
  flex: 0 0 auto;
}

.avatar-container :deep(.el-avatar) {
  border: 4px solid #fff;
  box-shadow: 0 14px 34px rgba(24, 33, 31, 0.18);
}

.edit-avatar {
  position: absolute;
  right: -8px;
  bottom: -8px;
  min-height: 28px;
  padding: 5px 10px;
  color: var(--pc-accent-strong);
  background: #ffffff;
  border-color: rgba(22, 125, 104, 0.24);
  border-radius: 8px;
  box-shadow: 0 8px 20px rgba(24, 33, 31, 0.12);
}

.user-details {
  min-width: 0;
}

.profile-kicker {
  margin: 0 0 8px;
  color: var(--pc-accent-strong);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0;
}

.user-details .nickname {
  margin: 0;
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 38px;
  font-weight: 700;
  line-height: 1.08;
  overflow-wrap: anywhere;
}

.user-details .profile-bio {
  max-width: 620px;
  margin: 12px 0 0;
  color: var(--pc-muted);
  font-size: 15px;
  line-height: 1.7;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.profile-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
}

.profile-stats span {
  min-height: 30px;
  padding: 6px 12px;
  color: var(--pc-ink);
  font-size: 13px;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(22, 125, 104, 0.14);
  border-radius: 8px;
}

.header-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
}

.header-actions :deep(.el-button) {
  border-radius: 8px;
}

@media (max-width: 768px) {
  .user-header {
    flex-direction: column;
    align-items: stretch;
    min-height: auto;
    padding: 20px;
  }

  .user-info {
    flex-direction: column;
    align-items: flex-start;
  }

  .header-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .profile-stats {
    width: 100%;
  }
}
</style>
