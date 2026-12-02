<script setup lang="ts">
import { Moon, Sunny, Top, Switch } from '@element-plus/icons-vue'
import { storeToRefs } from 'pinia'
import { useUiPreferencesStore } from '@/stores/uiPreferences'

const uiPreferences = useUiPreferencesStore()
const { chineseMode, isDark } = storeToRefs(uiPreferences)
const { toggleChineseMode, toggleTheme } = uiPreferences
</script>

<template>
  <div class="app-floating-tools" data-no-chinese-convert>
    <el-tooltip content="回到顶部" placement="left">
      <el-backtop :right="20" :bottom="140" :visibility-height="180" class="floating-backtop">
        <el-icon aria-hidden="true">
          <Top />
        </el-icon>
      </el-backtop>
    </el-tooltip>

    <el-tooltip
      :content="chineseMode === 'traditional' ? '切换为简体' : '切换为繁体'"
      placement="left"
    >
      <button
        class="floating-action"
        type="button"
        :aria-label="chineseMode === 'traditional' ? '切换为简体' : '切换为繁体'"
        @click="toggleChineseMode"
      >
        <el-icon aria-hidden="true">
          <Switch />
        </el-icon>
        <span>{{ chineseMode === 'traditional' ? '简' : '繁' }}</span>
      </button>
    </el-tooltip>

    <el-tooltip :content="isDark ? '切换为浅色模式' : '切换为深色模式'" placement="left">
      <button
        class="floating-action"
        type="button"
        :aria-label="isDark ? '切换为浅色模式' : '切换为深色模式'"
        :aria-pressed="isDark"
        @click="toggleTheme"
      >
        <el-icon aria-hidden="true">
          <Sunny v-if="isDark" />
          <Moon v-else />
        </el-icon>
      </button>
    </el-tooltip>
  </div>
</template>

<style scoped>
.app-floating-tools {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 35;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.floating-action,
:deep(.floating-backtop) {
  position: static;
  display: inline-flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-popover);
  color: var(--app-text);
  font: inherit;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  transition:
    border-color 160ms var(--ease-out),
    background-color 160ms var(--ease-out),
    color 160ms var(--ease-out),
    transform 160ms var(--ease-out);
}

.floating-action:hover,
:deep(.floating-backtop:hover) {
  border-color: var(--app-brand);
  background: var(--app-brand-soft);
  color: var(--app-brand);
}

@media (prefers-reduced-motion: no-preference) {
  .floating-action:hover,
  :deep(.floating-backtop:hover) {
    transform: translateY(-1px);
  }
}

.floating-action .el-icon,
:deep(.floating-backtop .el-icon) {
  font-size: 16px;
}

.floating-action span {
  font-size: 13px;
}

@media (max-width: 767px) {
  .app-floating-tools {
    right: max(12px, var(--safe-area-right));
    bottom: calc(16px + var(--safe-area-bottom));
    gap: 8px;
  }
}
</style>
