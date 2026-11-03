<script setup lang="ts">
import type { AiChatSession } from '@/types/ai'

defineProps<{
  sessions: AiChatSession[]
  activeSessionId?: number
  loading: boolean
  streaming: boolean
}>()

const emit = defineEmits<{
  select: [sessionId: number]
  delete: [session: AiChatSession]
}>()

function formatTime(value?: string) {
  return value ? value.replace('T', ' ') : ''
}

function sessionTitle(session: AiChatSession) {
  return session.title || '新对话'
}
</script>

<template>
  <section class="ai-session-list" aria-label="AI会话历史">
    <el-skeleton v-if="loading" :rows="3" animated />

    <el-empty v-else-if="sessions.length === 0" description="暂无AI会话" :image-size="72" />

    <button
      v-for="session in sessions"
      v-else
      :key="session.id"
      class="ai-session-item"
      :class="{ active: session.id === activeSessionId }"
      type="button"
      @click="emit('select', session.id)"
    >
      <span class="ai-session-title">{{ sessionTitle(session) }}</span>
      <span class="ai-session-meta">
        {{ session.messageCount }} 条 · {{ formatTime(session.lastMessageAt || session.createTime) }}
      </span>
      <el-button
        text
        size="small"
        type="danger"
        :disabled="streaming"
        @click.stop="emit('delete', session)"
      >
        删除
      </el-button>
    </button>
  </section>
</template>

<style scoped>
.ai-session-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 220px;
  overflow: auto;
  padding: 14px 18px;
  border-bottom: 1px solid var(--app-border);
}

.ai-session-item {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 8px;
  width: 100%;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 10px;
  background: var(--app-surface-soft);
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.ai-session-item.active {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
}

.ai-session-title {
  overflow: hidden;
  color: var(--app-heading);
  font-size: 14px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-session-meta {
  grid-column: 1;
  color: var(--app-muted);
  font-size: 12px;
}

.ai-session-item .el-button {
  grid-column: 2;
  grid-row: 1 / span 2;
  align-self: center;
}
</style>
