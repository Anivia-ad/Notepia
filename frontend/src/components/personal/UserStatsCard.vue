<template>
  <el-card class="data-overview" shadow="never">
    <template #header>
      <div class="card-header">
        <div class="header-title">
          <div class="header-icon-shell" aria-hidden="true">
            <el-icon class="header-icon"><DataAnalysis /></el-icon>
          </div>
          <span>数据概览</span>
        </div>
      </div>
    </template>
    <div class="overview-stats">
      <div class="stat-item">
        <div class="stat-meta">
          <div class="stat-icon-shell stat-icon-shell--notes" aria-hidden="true">
            <el-icon class="stat-icon"><CollectionTag /></el-icon>
          </div>
          <div class="stat-value">{{ userStats.totalNotes }}</div>
        </div>
        <div class="stat-label">总发布笔记</div>
      </div>
      <div class="stat-item">
        <div class="stat-meta">
          <div class="stat-icon-shell stat-icon-shell--views" aria-hidden="true">
            <el-icon class="stat-icon"><View /></el-icon>
          </div>
          <div class="stat-value">{{ formatCompactNumber(userStats.totalViews) }}</div>
        </div>
        <div class="stat-label">总阅读量</div>
      </div>
    </div>
    <p class="overview-note">保持更新节奏，让课程复盘更容易被再次检索。</p>
  </el-card>
</template>

<script setup lang="ts">
import { CollectionTag, DataAnalysis, View } from '@element-plus/icons-vue'
import type { UserStats } from '@/types/user'
import { formatCompactNumber } from '@/utils/format'

defineProps<{
  userStats: UserStats
}>()
</script>

<style scoped>
.data-overview {
  position: sticky;
  top: 18px;
  border: 1px solid var(--pc-line);
  border-radius: 8px;
  box-shadow: 0 12px 30px rgba(24, 33, 31, 0.06);
}

.data-overview :deep(.el-card__header) {
  padding: 16px 18px;
  color: var(--pc-accent-strong);
  font-weight: 800;
  border-bottom-color: var(--pc-line);
}

.data-overview :deep(.el-card__body) {
  padding: 18px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.header-title {
  display: flex;
  align-items: center;
  gap: 12px;
}

.header-icon-shell,
.stat-icon-shell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 1px solid rgba(22, 125, 104, 0.14);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
}

.header-icon-shell {
  width: 42px;
  height: 42px;
  border-radius: 14px;
  color: var(--pc-accent-strong);
  background:
    radial-gradient(circle at 30% 30%, rgba(255, 255, 255, 0.9), transparent 42%),
    linear-gradient(135deg, rgba(22, 125, 104, 0.18), rgba(15, 95, 80, 0.08));
}

.header-icon {
  font-size: 20px;
}

.overview-stats {
  display: grid;
  gap: 10px;
}

.stat-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  min-height: 54px;
  padding: 10px 12px;
  background: var(--pc-wash);
  border-radius: 8px;
}

.stat-meta {
  display: flex;
  align-items: center;
  gap: 12px;
}

.stat-icon-shell {
  width: 38px;
  height: 38px;
  border-radius: 12px;
}

.stat-icon-shell--notes {
  color: #0f5f50;
  background: linear-gradient(135deg, rgba(22, 125, 104, 0.18), rgba(22, 125, 104, 0.06));
}

.stat-icon-shell--views {
  color: #1d6c83;
  background: linear-gradient(135deg, rgba(34, 132, 160, 0.16), rgba(34, 132, 160, 0.05));
}

.stat-icon {
  font-size: 18px;
}

.stat-value {
  color: var(--pc-accent-strong);
  font-size: 24px;
  font-weight: 900;
  line-height: 1;
}

.stat-label {
  font-size: 12px;
  color: var(--pc-muted);
}

.overview-note {
  margin: 14px 0 0;
  color: var(--pc-muted);
  font-size: 13px;
  line-height: 1.7;
}

@media (max-width: 1200px) {
  .data-overview {
    position: static;
  }
}
</style>
