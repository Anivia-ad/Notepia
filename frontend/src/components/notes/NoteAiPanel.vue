<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import { Close, Minus } from '@element-plus/icons-vue'
import NoteAiMessageList from '@/components/notes/NoteAiMessageList.vue'
import NoteAiSessionList from '@/components/notes/NoteAiSessionList.vue'
import NoteMindmapPanel from '@/components/notes/NoteMindmapPanel.vue'
import { useNoteAiChat } from '@/composables/useNoteAiChat'
import { useMobileViewport } from '@/composables/useMobileViewport'
import { useAuthStore } from '@/stores/auth'
import { resolveAssistantTab } from '@/utils/assistantEntry'
import { buildWeChatMpAuthorizeUrl } from '@/utils/oauthRedirect'
import { isWeChatBrowser, shouldShowWeChatQuickLogin } from '@/utils/wechat'

const props = defineProps<{
  noteId: number
  mobileOpen?: boolean
}>()

const emit = defineEmits<{
  collapse: []
  'close-mobile': []
}>()

const router = useRouter()
const route = useRoute()
const activeTab = ref<'chat' | 'mindmap'>('chat')
const { isMobile } = useMobileViewport()

watch(
  () => route.query.aiTab,
  (rawTab) => {
    const rawValue = Array.isArray(rawTab) ? rawTab[0] : rawTab
    if (rawValue === 'chat' || rawValue === 'mindmap') {
      activeTab.value = resolveAssistantTab(rawValue)
    }
  },
  { immediate: true },
)

const { isLoggedIn: loggedIn, loginUser } = storeToRefs(useAuthStore())
const showWeChatQuickLogin = computed(() =>
  shouldShowWeChatQuickLogin(loggedIn.value, isWeChatBrowser()),
)
const wechatAuthorizeUrl = computed(() => buildWeChatMpAuthorizeUrl(route.fullPath))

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
</script>

<template>
  <aside
    class="note-ai-panel"
    :class="{ 'is-mobile-open': mobileOpen }"
    :role="mobileOpen ? 'dialog' : undefined"
    :aria-modal="mobileOpen ? 'true' : undefined"
    aria-label="AI 学习助手"
  >
    <header class="ai-panel-header">
      <div class="ai-panel-title">
        <h2>AI 学习助手</h2>
        <span v-if="loggedIn" class="ai-current-user">
          {{ loginUser?.nickname?.trim() || loginUser?.username }}
        </span>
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
        <el-tooltip content="收起 (Ctrl+B)" placement="bottom">
          <el-button
            class="ai-icon-button desktop-collapse-btn"
            size="small"
            circle
            aria-label="收起 AI 学习助手"
            @click="emit('collapse')"
          >
            <el-icon aria-hidden="true"><Minus /></el-icon>
          </el-button>
        </el-tooltip>
        <el-button
          class="ai-icon-button mobile-close-btn"
          size="small"
          circle
          aria-label="关闭 AI 学习助手抽屉"
          @click="emit('close-mobile')"
        >
          <el-icon aria-hidden="true"><Close /></el-icon>
        </el-button>
      </div>
    </header>

    <el-alert
      v-if="!loggedIn"
      title="登录后可使用AI会话和思维导图"
      type="info"
      show-icon
      :closable="false"
      class="ai-panel-alert"
    >
      <template #default>
        <div class="ai-login-actions">
          <a
            v-if="showWeChatQuickLogin"
            :href="wechatAuthorizeUrl"
            class="wechat-inline-login-btn"
            data-testid="ai-wechat-login-btn"
          >
            微信一键授权登录
          </a>
          <el-button
            :link="!showWeChatQuickLogin"
            :plain="showWeChatQuickLogin"
            :type="showWeChatQuickLogin ? 'default' : 'primary'"
            class="ai-login-action-btn"
            @click="handleRequireLogin"
          >
            {{ showWeChatQuickLogin ? '账号登录' : '前往登录' }}
          </el-button>
        </div>
      </template>
    </el-alert>

    <template v-else>
      <el-tabs v-model="activeTab" class="ai-panel-tabs">
        <el-tab-pane label="AI 对话" name="chat">
          <el-alert
            v-if="errorMessage"
            :title="errorMessage"
            type="error"
            show-icon
            :closable="false"
            class="ai-tab-alert"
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
              :rows="isMobile ? 2 : 3"
              maxlength="1000"
              show-word-limit
              resize="none"
              :disabled="streaming"
              placeholder="输入围绕当前笔记的问题 (Ctrl+Enter 发送)"
              @update:model-value="updateDraftQuestion(String($event))"
              @keydown.ctrl.enter.prevent="sendQuestion"
            />
            <el-button type="primary" :loading="streaming" @click="sendQuestion">发送</el-button>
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
  position: sticky;
  top: 84px;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: calc(100vh - 116px);
  min-height: 520px;
  max-height: 700px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  background: var(--app-surface);
  overflow: hidden;
}

.ai-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--app-border-soft);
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
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
}

.ai-current-user {
  color: var(--app-muted);
  font-size: 13px;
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

.mobile-close-btn {
  display: none;
}

.ai-panel-alert {
  width: auto;
  margin: 12px 16px 0;
}

.ai-login-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.wechat-inline-login-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 0 14px;
  border: 1px solid var(--app-brand-fill);
  border-radius: var(--radius-md);
  background: var(--app-brand-fill);
  color: var(--app-on-brand);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  transition:
    background-color 160ms var(--ease-out),
    border-color 160ms var(--ease-out);
}

.wechat-inline-login-btn:hover {
  border-color: var(--app-brand-hover);
  background: var(--app-brand-hover);
  color: var(--app-on-brand);
}

.ai-login-action-btn {
  border-radius: var(--radius-md);
}

.ai-tab-alert {
  width: 100%;
  margin-top: 8px;
}

.ai-composer {
  display: grid;
  gap: 8px;
  padding: 10px 16px 14px;
  border-top: 1px solid var(--app-border-soft);
}

.ai-composer .el-button {
  justify-self: end;
}

.ai-panel-tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 0 16px 12px;
}

.ai-panel-tabs :deep(.el-tabs__header) {
  margin: 0 0 6px;
}

.ai-panel-tabs :deep(.el-tabs__nav-wrap)::after {
  height: 1px;
}

.ai-panel-tabs :deep(.el-tabs__item) {
  height: 36px;
  line-height: 36px;
  padding: 0 12px;
  font-size: 14px;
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

@media (max-width: 1199px) {
  .note-ai-panel {
    position: static;
    height: 540px;
    max-height: none;
  }
}

@media (max-width: 767px) {
  .note-ai-panel {
    display: none;
  }

  .note-ai-panel.is-mobile-open {
    display: flex;
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    top: max(10dvh, calc(16px + var(--safe-area-top)));
    z-index: 50;
    height: auto;
    min-height: 0;
    max-height: none;
    padding-bottom: var(--safe-area-bottom);
    border-radius: 16px 16px 0 0;
    box-shadow: var(--app-shadow-popover);
    overscroll-behavior: contain;
  }

  .desktop-collapse-btn {
    display: none;
  }

  .mobile-close-btn {
    display: inline-flex;
    width: var(--touch-target-min);
    height: var(--touch-target-min);
  }

  .ai-window-actions :deep(.el-button),
  .wechat-inline-login-btn,
  .ai-login-action-btn {
    min-height: var(--touch-target-min);
  }

  .ai-panel-tabs :deep(.el-tabs__item) {
    height: var(--touch-target-min);
    line-height: var(--touch-target-min);
  }

  .ai-composer {
    padding: 10px 0 max(12px, var(--safe-area-bottom));
  }

  .ai-composer .el-button {
    min-height: var(--touch-target-min);
    min-width: 96px;
  }
}
</style>
