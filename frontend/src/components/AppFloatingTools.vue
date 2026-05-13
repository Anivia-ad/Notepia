<script setup lang="ts">
import { Moon, Sunny, Top, Switch } from '@element-plus/icons-vue'
import { storeToRefs } from 'pinia'
import { useChineseConversion } from '@/composables/useChineseConversion'
import { useUiPreferencesStore } from '@/stores/uiPreferences'

const uiPreferences = useUiPreferencesStore()
const { chineseMode, isDark } = storeToRefs(uiPreferences)
const { toggleChineseMode, toggleTheme } = uiPreferences

useChineseConversion(chineseMode)
</script>

<template>
  <div class="app-floating-tools" data-no-chinese-convert>
    <el-tooltip content="回到顶部" placement="left">
      <el-backtop :right="24" :bottom="160" :visibility-height="180" class="floating-backtop">
        <el-icon>
          <Top />
        </el-icon>
      </el-backtop>
    </el-tooltip>

    <el-tooltip
      :content="chineseMode === 'traditional' ? '切换为简体' : '切换为繁体'"
      placement="left"
    >
      <button class="floating-action" type="button" @click="toggleChineseMode">
        <el-icon>
          <Switch />
        </el-icon>
        <span>{{ chineseMode === 'traditional' ? '简' : '繁' }}</span>
      </button>
    </el-tooltip>

    <el-tooltip :content="isDark ? '切换为浅色模式' : '切换为暗黑模式'" placement="left">
      <button
        class="floating-action"
        type="button"
        :aria-label="isDark ? '切换为浅色模式' : '切换为暗黑模式'"
        @click="toggleTheme"
      >
        <el-icon>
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
  right: 24px;
  bottom: 24px;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.floating-action,
:deep(.floating-backtop) {
  position: static;
  display: inline-flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-surface);
  box-shadow: var(--app-shadow-soft);
  color: var(--app-text);
  font: inherit;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    color 0.2s ease,
    transform 0.2s ease;
}

.floating-action:hover,
:deep(.floating-backtop:hover) {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
  color: var(--app-accent);
  transform: translateY(-1px);
}

.floating-action .el-icon,
:deep(.floating-backtop .el-icon) {
  font-size: 18px;
}

.floating-action span {
  font-size: 13px;
}

@media (max-width: 640px) {
  .app-floating-tools {
    right: 14px;
    bottom: 16px;
    gap: 8px;
  }

  .floating-action,
  :deep(.floating-backtop) {
    width: 40px;
    height: 40px;
  }
}
</style>
