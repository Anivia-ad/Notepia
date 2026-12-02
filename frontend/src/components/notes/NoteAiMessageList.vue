<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import AiMessageItem from '@/components/notes/AiMessageItem.tsx'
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

    <el-empty v-else-if="!activeSessionId" description="新建会话后开始提问" :image-size="72" />

    <el-empty v-else-if="messages.length === 0" description="围绕这篇笔记提出一个问题" :image-size="72" />

    <AiMessageItem
      v-for="message in messages"
      v-else
      :key="message.id"
      :message="message"
      :markdown-theme="markdownTheme"
      :markdown-preview-theme="markdownPreviewTheme"
      :markdown-code-theme="markdownCodeTheme"
    />
  </section>
</template>

<style scoped>
.ai-message-list {
  flex: 1;
  min-width: 0;
  min-height: 200px;
  overflow: auto;
  padding: 12px 4px 12px 0;
}

.ai-message {
  margin-bottom: 12px;
  min-width: 0;
}

.ai-message-role {
  margin-bottom: 4px;
  color: var(--app-muted);
  font-size: 13px;
  font-weight: 600;
}

.ai-message-content {
  margin: 0;
  border: 1px solid var(--app-border-soft);
  border-radius: var(--radius-md);
  padding: 10px 12px;
  background: var(--app-surface-soft);
  color: var(--app-text);
  font-size: 15px;
  line-height: 1.65;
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
  font-size: 15px;
  line-height: 1.65;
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
  margin: 12px 0 6px;
  letter-spacing: 0;
  color: var(--app-heading);
}

.markdown-answer :deep(.md-editor-preview h1),
.markdown-answer :deep(.md-editor-preview h2) {
  font-size: 17px;
}

.markdown-answer :deep(.md-editor-preview h3) {
  font-size: 15px;
}

.markdown-answer :deep(.md-editor-preview ul),
.markdown-answer :deep(.md-editor-preview ol) {
  margin: 8px 0;
  padding-left: 20px;
}

.markdown-answer :deep(.md-editor-preview pre) {
  max-width: 100%;
  overflow: auto;
  border-radius: var(--radius-md);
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
  border-color: var(--app-border-soft);
  background: var(--app-brand-soft);
  color: var(--app-heading);
}

.ai-message.failed :deep(.ai-message-content) {
  border-color: var(--app-danger);
  background: var(--app-danger-soft);
  color: var(--app-danger);
}

@media (max-width: 767px) {
  .ai-message-list {
    min-height: 120px;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }
}
</style>
