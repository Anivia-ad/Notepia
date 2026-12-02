<template>
  <header class="user-header">
    <div class="user-info">
      <div class="avatar-container">
        <el-avatar :size="84" :src="userInfo.avatar">
          {{ avatarFallback }}
        </el-avatar>
      </div>
      <div class="user-details">
        <h1 class="nickname">{{ displayName }}</h1>
        <p v-if="displayBio" class="profile-bio">{{ displayBio }}</p>
        <p class="profile-stats tabular-nums">
          <span>{{ roleLabel }}</span>
          <span aria-hidden="true">·</span>
          <span>笔记 {{ userStats.totalNotes }}</span>
          <span aria-hidden="true">·</span>
          <span>阅读 {{ formatCompactNumber(userStats.totalViews) }}</span>
        </p>
      </div>
    </div>
    <div class="header-actions">
      <el-button :icon="Lock" @click="$emit('security-settings')">安全设置</el-button>
      <el-button type="primary" :icon="Edit" @click="$emit('edit-profile')">修改个人信息</el-button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Edit, Lock } from '@element-plus/icons-vue'
import type { UserProfile, UserStats } from '@/types/user'
import { formatCompactNumber } from '@/utils/format'

const props = defineProps<{
  roleLabel: string
  userInfo: UserProfile
  userStats: UserStats
}>()

defineEmits<{
  'edit-profile': []
  'security-settings': []
}>()

const displayName = computed(() => props.userInfo.nickname?.trim() || props.userInfo.username)
const displayBio = computed(() => props.userInfo.bio?.trim() ?? '')
const avatarFallback = computed(() => displayName.value.slice(0, 1).toUpperCase() || 'U')
</script>

<style scoped>
.user-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 24px;
  padding: 24px;
  color: var(--app-text);
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
}

.user-info {
  display: flex;
  align-items: center;
  gap: 20px;
  min-width: 0;
}

.avatar-container {
  flex: 0 0 auto;
}

.avatar-container :deep(.el-avatar) {
  border: 2px solid var(--app-border);
  background: var(--app-brand-fill);
  color: var(--app-on-brand);
  font-size: 28px;
  font-weight: 700;
}

.user-details {
  min-width: 0;
}

.user-details .nickname {
  margin: 0;
  color: var(--app-heading);
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.22;
  overflow-wrap: anywhere;
}

.user-details .profile-bio {
  max-width: 65ch;
  margin: 8px 0 0;
  color: var(--app-subtle);
  font-size: 15px;
  line-height: 1.65;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.profile-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin: 12px 0 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

.header-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  flex-shrink: 0;
}

.header-actions :deep(.el-button) {
  border-radius: var(--radius-md);
}

@media (max-width: 767px) {
  .user-header {
    flex-direction: column;
    align-items: stretch;
    padding: 20px 16px;
    gap: 16px;
  }

  .user-info {
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
  }

  .user-details .nickname {
    font-size: 24px;
  }

  .header-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .header-actions :deep(.el-button) {
    flex: 1 1 130px;
    min-height: var(--touch-target-min);
    margin-left: 0;
  }
}
</style>
