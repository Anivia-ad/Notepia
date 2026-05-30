<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { MdPreview } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import type { LocalAiChatMessage } from '@/composables/useNoteAiChat'
import { useUiPreferencesStore } from '@/stores/uiPreferences'

const props = defineProps<{
  messages: LocalAiChatMessage[]
  loading: boolean
  activeSessionId?: number
}>()

const messageListRef = ref<HTMLElement>()
const { markdownTheme, markdownPreviewTheme, markdownCodeTheme } = storeToRefs(
  useUiPreferencesStore(),
)

async function scrollToBottom() {
  await nextTick()
  const messageList = messageListRef.value
  if (messageList) {
    messageList.scrollTop = messageList.scrollHeight
  }
}

watch(
  () => props.loading,
  (loading) => {
    if (!loading) {
      void scrollToBottom()
    }
  },
)

watch(
  () => props.messages,
  () => {
    void scrollToBottom()
  },
  { deep: true },
)
</script>

<template>
  <section ref="messageListRef" class="ai-message-list" aria-label="AI会话消息">
    <el-skeleton v-if="loading" :rows="5" animated />

    <el-empty v-else-if="!activeSessionId" description="新建会话后开始提问" :image-size="88" />

    <el-empty v-else-if="messages.length === 0" description="围绕这篇笔记提出一个问题" :image-size="88" />

    <article
      v-for="message in messages"
      v-else
      :key="message.id"
      class="ai-message"
      :class="[message.role, message.status]"
    >
      <div class="ai-message-role">{{ message.role === 'user' ? '我' : 'AI' }}</div>
      <p v-if="message.role === 'user'" class="ai-message-content">
        {{ message.content || (message.pending ? '正在生成...' : '') }}
      </p>
      <div v-else class="ai-message-content markdown-answer">
        <MdPreview
          v-if="message.content"
          :model-value="message.content"
          language="zh-CN"
          :theme="markdownTheme"
          :preview-theme="markdownPreviewTheme"
          :code-theme="markdownCodeTheme"
        />
        <span v-else-if="message.pending">正在生成...</span>
      </div>
    </article>
  </section>
</template>

<style scoped>
.ai-message-list {
  flex: 1;
  min-width: 0;
  min-height: 280px;
  overflow: auto;
  padding: 16px 18px;
}

.ai-message {
  margin-bottom: 12px;
  min-width: 0;
}

.ai-message-role {
  margin-bottom: 5px;
  color: var(--app-muted);
  font-size: 12px;
  font-weight: 700;
}

.ai-message-content {
  margin: 0;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 10px 12px;
  background: var(--app-surface-soft);
  color: var(--app-text);
  font-size: 14px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
  min-width: 0;
}

.markdown-answer {
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.markdown-answer :deep(.md-editor),
.markdown-answer :deep(.md-editor-previewOnly),
.markdown-answer :deep(.md-editor-content),
.markdown-answer :deep(.md-editor-preview) {
  background: transparent;
}

.markdown-answer :deep(.md-editor-preview-wrapper) {
  padding: 0;
  background: transparent;
  color: var(--app-text);
  font-size: 14px;
  line-height: 1.75;
}

.markdown-answer :deep(.md-editor-preview) {
  width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.markdown-answer :deep(.md-editor-preview p),
.markdown-answer :deep(.md-editor-preview li) {
  overflow-wrap: anywhere;
  word-break: break-word;
}

.markdown-answer :deep(.md-editor-preview p) {
  margin: 0 0 10px;
}

.markdown-answer :deep(.md-editor-preview p:last-child) {
  margin-bottom: 0;
}

.markdown-answer :deep(.md-editor-preview h1),
.markdown-answer :deep(.md-editor-preview h2),
.markdown-answer :deep(.md-editor-preview h3) {
  margin: 14px 0 8px;
  letter-spacing: 0;
  color: var(--app-heading);
}

.markdown-answer :deep(.md-editor-preview h1) {
  font-size: 20px;
}

.markdown-answer :deep(.md-editor-preview h2) {
  font-size: 18px;
}

.markdown-answer :deep(.md-editor-preview h3) {
  font-size: 16px;
}

.markdown-answer :deep(.md-editor-preview ul),
.markdown-answer :deep(.md-editor-preview ol) {
  margin: 8px 0;
  padding-left: 22px;
}

.markdown-answer :deep(.md-editor-preview pre) {
  max-width: 100%;
  overflow: auto;
  border-radius: 8px;
  white-space: pre;
}

.markdown-answer :deep(.md-editor-preview code) {
  word-break: break-word;
  overflow-wrap: anywhere;
}

.markdown-answer :deep(.md-editor-preview pre code) {
  word-break: normal;
  overflow-wrap: normal;
  white-space: pre;
}

.markdown-answer :deep(.md-editor-preview table) {
  display: block;
  max-width: 100%;
  overflow: auto;
}

.ai-message.user .ai-message-content {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
}

.ai-message.failed :deep(.ai-message-content) {
  border-color: var(--el-color-danger-light-5);
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
}
</style>
