<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChatDotRound, Minus } from '@element-plus/icons-vue'
import NoteAiMessageList from '@/components/notes/NoteAiMessageList.vue'
import NoteAiSessionList from '@/components/notes/NoteAiSessionList.vue'
import { useNoteAiChat } from '@/composables/useNoteAiChat'
import { getLoginUser, isLoggedIn } from '@/utils/auth'

const props = defineProps<{
  noteId: number
}>()

const router = useRouter()
const route = useRoute()
const minimized = ref(false)

const loggedIn = computed(() => isLoggedIn())
const loginUser = computed(() => getLoginUser())

const chat = useNoteAiChat(
  computed(() => props.noteId),
  {
    enabled: loggedIn,
    onRequireLogin() {
      void router.push({
        path: '/login',
        query: {
          redirect: route.fullPath,
        },
      })
    },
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
      <div>
        <p class="ai-eyebrow">AI 学习助手</p>
        <h2>基于当前笔记提问</h2>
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
      title="登录后可使用AI会话和历史记录"
      type="info"
      show-icon
      :closable="false"
      class="ai-panel-alert"
    />

    <template v-else>
      <div class="ai-current-user">当前用户：{{ loginUser?.username }}</div>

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
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 18px 14px;
  border-bottom: 1px solid var(--app-border);
}

.ai-eyebrow {
  margin: 0 0 4px;
  color: var(--app-accent);
  font-size: 13px;
  font-weight: 700;
}

.ai-panel-header h2 {
  margin: 0;
  color: var(--app-heading);
  font-size: 18px;
  line-height: 1.3;
}

.ai-window-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}

.ai-icon-button {
  color: var(--app-muted);
}

.ai-current-user {
  padding: 12px 18px 0;
  color: var(--app-muted);
  font-size: 13px;
}

.ai-panel-alert {
  margin: 14px 18px 0;
}

.ai-composer {
  display: grid;
  gap: 10px;
  padding: 14px 18px 18px;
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
</style>
