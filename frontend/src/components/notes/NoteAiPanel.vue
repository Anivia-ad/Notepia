<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import { ChatDotRound, Minus } from '@element-plus/icons-vue'
import NoteAiMessageList from '@/components/notes/NoteAiMessageList.vue'
import NoteAiSessionList from '@/components/notes/NoteAiSessionList.vue'
import NoteMindmapPanel from '@/components/notes/NoteMindmapPanel.vue'
import { useNoteAiChat } from '@/composables/useNoteAiChat'
import { useAuthStore } from '@/stores/auth'
import { resolveAssistantTab } from '@/utils/assistantEntry'

const props = defineProps<{
  noteId: number
}>()

const router = useRouter()
const route = useRoute()
const minimized = ref(false)
const activeTab = ref<'chat' | 'mindmap'>('chat')

watch(
  () => route.query.aiTab,
  (rawTab) => {
    const rawValue = Array.isArray(rawTab) ? rawTab[0] : rawTab
    if (rawValue === 'chat' || rawValue === 'mindmap') {
      activeTab.value = resolveAssistantTab(rawValue)
      minimized.value = false
    }
  },
  { immediate: true },
)

const { isLoggedIn: loggedIn, loginUser } = storeToRefs(useAuthStore())

function handleRequireLogin() {
  void router.push({
    path: '/login',
    query: {
      redirect: route.fullPath,
    },
  })
}

const chat = useNoteAiChat(
  computed(() => props.noteId),
  {
    enabled: loggedIn,
    onRequireLogin: handleRequireLogin,
  },
)
const {
  activeSessionId,
  draftQuestion,
  errorMessage,
  loadingMessages,
  loadingSessions,
  messages,
  sessions,
  streaming,
} = chat.state
const { createSession, deleteSession, selectSession, sendQuestion, updateDraftQuestion } = chat.actions

function toggleMinimized() {
  minimized.value = !minimized.value
}

function handleKeyboardToggle(event: KeyboardEvent) {
  if (!event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
    return
  }

  if (event.key.toLowerCase() !== 'b') {
    return
  }

  event.preventDefault()
  toggleMinimized()
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyboardToggle)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeyboardToggle)
})
</script>

<template>
  <button
    v-if="minimized"
    class="note-ai-launcher"
    type="button"
    aria-label="打开AI学习助手"
    title="AI学习助手 Ctrl+B"
    @click="toggleMinimized"
  >
    <el-icon><ChatDotRound /></el-icon>
    <span>AI</span>
  </button>

  <aside v-else class="note-ai-panel" aria-label="AI学习助手浮窗">
    <header class="ai-panel-header">
      <div class="ai-panel-title">
        <h2>AI 学习助手</h2>
        <span v-if="loggedIn" class="ai-current-user">{{ loginUser?.nickname?.trim() || loginUser?.username }}</span>
      </div>
      <div class="ai-window-actions">
        <el-button
          size="small"
          type="primary"
          :disabled="!loggedIn || streaming"
          @click="createSession"
        >
          新对话
        </el-button>
        <el-tooltip content="最小化 Ctrl+B" placement="bottom">
          <el-button
            class="ai-icon-button"
            size="small"
            circle
            aria-label="最小化AI学习助手"
            @click="toggleMinimized"
          >
            <el-icon><Minus /></el-icon>
          </el-button>
        </el-tooltip>
      </div>
    </header>

    <el-alert
      v-if="!loggedIn"
      title="登录后可使用AI会话和思维导图"
      type="info"
      show-icon
      :closable="false"
      class="ai-panel-alert"
    />

    <template v-else>
      <el-tabs v-model="activeTab" class="ai-panel-tabs">
        <el-tab-pane label="AI 对话" name="chat">
          <el-alert
            v-if="errorMessage"
            :title="errorMessage"
            type="error"
            show-icon
            :closable="false"
            class="ai-panel-alert"
          />

          <NoteAiSessionList
            :sessions="sessions"
            :active-session-id="activeSessionId"
            :loading="loadingSessions"
            :streaming="streaming"
            @select="selectSession"
            @delete="deleteSession"
          />

          <NoteAiMessageList
            :messages="messages"
            :loading="loadingMessages"
            :active-session-id="activeSessionId"
          />

          <footer class="ai-composer">
            <el-input
              :model-value="draftQuestion"
              type="textarea"
              :rows="3"
              maxlength="1000"
              show-word-limit
              resize="none"
              :disabled="streaming"
              placeholder="请输入围绕当前笔记的问题"
              @update:model-value="updateDraftQuestion(String($event))"
              @keydown.ctrl.enter.prevent="sendQuestion"
            />
            <el-button
              type="primary"
              :loading="streaming"
              @click="sendQuestion"
            >
              发送
            </el-button>
          </footer>
        </el-tab-pane>

        <el-tab-pane label="思维导图" name="mindmap">
          <NoteMindmapPanel
            :note-id="noteId"
            :logged-in="loggedIn"
            @require-login="handleRequireLogin"
          />
        </el-tab-pane>
      </el-tabs>
    </template>
  </aside>
</template>

<style scoped>
.note-ai-panel {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 30;
  display: flex;
  flex-direction: column;
  width: min(460px, calc(100vw - 32px));
  height: min(720px, calc(100vh - 48px));
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-surface);
  box-shadow: var(--app-shadow-soft);
}

.note-ai-launcher {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 30;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid var(--app-accent);
  border-radius: 999px;
  padding: 12px 16px;
  background: var(--app-heading);
  color: var(--app-surface);
  box-shadow: var(--app-shadow-soft);
  font: inherit;
  font-weight: 800;
  cursor: pointer;
}

.note-ai-launcher .el-icon {
  font-size: 18px;
}

.ai-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--app-border);
}

.ai-panel-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.ai-panel-header h2 {
  margin: 0;
  color: var(--app-heading);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.2;
}

.ai-current-user {
  color: var(--app-muted);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ai-window-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
}

.ai-icon-button {
  color: var(--app-muted);
}

.ai-panel-alert {
  margin: 10px 14px 0;
}

.ai-composer {
  display: grid;
  gap: 8px;
  padding: 10px 14px 12px;
  border-top: 1px solid var(--app-border);
}

.ai-composer .el-button {
  justify-self: end;
}

@media (max-width: 760px) {
  .note-ai-panel {
    right: 12px;
    bottom: 12px;
    width: calc(100vw - 24px);
    height: min(680px, calc(100vh - 24px));
  }

  .note-ai-launcher {
    right: 14px;
    bottom: 14px;
  }
}

.ai-panel-tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 0 14px 10px;
}

.ai-panel-tabs :deep(.el-tabs__header) {
  margin: 0 0 6px;
}

.ai-panel-tabs :deep(.el-tabs__nav-wrap)::after {
  height: 1px;
}

.ai-panel-tabs :deep(.el-tabs__item) {
  height: 32px;
  line-height: 32px;
  padding: 0 12px;
  font-size: 13px;
}

.ai-panel-tabs :deep(.el-tabs__content) {
  flex: 1;
  display: flex;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.ai-panel-tabs :deep(.el-tab-pane) {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
</style>
