<template>
  <section class="data-overview" aria-label="数据概览">
    <h2 class="overview-title">数据概览</h2>

    <div class="overview-stats">
      <div class="stat-item">
        <span class="stat-label">总发布笔记</span>
        <strong class="stat-value tabular-nums">{{ userStats.totalNotes }}</strong>
      </div>
      <div class="stat-item">
        <span class="stat-label">总阅读量</span>
        <strong class="stat-value tabular-nums">{{ formatCompactNumber(userStats.totalViews) }}</strong>
      </div>
    </div>

    <p class="overview-note">保持更新节奏，让课程复盘更容易被再次检索。</p>
  </section>
</template>

<script setup lang="ts">
import type { UserStats } from '@/types/user'
import { formatCompactNumber } from '@/utils/format'

defineProps<{
  userStats: UserStats
}>()
</script>

<style scoped>
.data-overview {
  position: sticky;
  top: 84px;
  padding: 20px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
}

.overview-title {
  margin: 0 0 14px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--app-border-soft);
  color: var(--app-heading);
  font-size: 15px;
  font-weight: 600;
}

.overview-stats {
  display: grid;
  gap: 10px;
}

.stat-item {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  background: var(--app-surface-soft);
  border: 1px solid var(--app-border-soft);
  border-radius: var(--radius-md);
}

.stat-value {
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
}

.stat-label {
  font-size: 13px;
  color: var(--app-muted);
}

.overview-note {
  margin: 14px 0 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.55;
}

@media (max-width: 1120px) {
  .data-overview {
    position: static;
  }
}
</style>
