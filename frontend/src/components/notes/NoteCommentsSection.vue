<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { createComment, getNoteComments } from '@/api/comment'
import type { CommentItem } from '@/types/comment'
import { useAuthStore } from '@/stores/auth'
import { buildWeChatMpAuthorizeUrl } from '@/utils/oauthRedirect'
import { isWeChatBrowser, shouldShowWeChatQuickLogin } from '@/utils/wechat'

const props = defineProps<{
  noteId: number
}>()

const router = useRouter()
const route = useRoute()

const comments = ref<CommentItem[]>([])
const loading = ref(false)
const errorMessage = ref('')
const submitting = ref(false)
const commentContent = ref('')

const { isLoggedIn: loggedIn, loginUser } = storeToRefs(useAuthStore())
const showWeChatQuickLogin = computed(() =>
  shouldShowWeChatQuickLogin(loggedIn.value, isWeChatBrowser()),
)
const wechatAuthorizeUrl = computed(() => buildWeChatMpAuthorizeUrl(route.fullPath))

function goToLogin() {
  void router.push({
    path: '/login',
    query: {
      redirect: route.fullPath,
    },
  })
}

function formatTime(value?: string) {
  return value ? value.replace('T', ' ') : ''
}

async function loadComments() {
  if (!props.noteId) {
    comments.value = []
    errorMessage.value = '笔记不存在'
    return
  }

  loading.value = true
  errorMessage.value = ''

  try {
    comments.value = (await getNoteComments(props.noteId)) ?? []
  } catch (error) {
    comments.value = []
    errorMessage.value = error instanceof Error ? error.message : '评论加载失败'
  } finally {
    loading.value = false
  }
}

async function handleSubmit() {
  const content = commentContent.value.trim()

  if (!loggedIn.value) {
    goToLogin()
    return
  }

  if (!content) {
    ElMessage.warning('请输入评论内容')
    return
  }

  submitting.value = true

  try {
    await createComment({
      noteId: props.noteId,
      content,
    })

    ElMessage.success('评论发布成功')
    commentContent.value = ''
    await loadComments()
  } catch {
    // 请求层已统一提示错误，这里显式吞掉异常，避免继续冒泡到 Vue。
  } finally {
    submitting.value = false
  }
}

watch(
  () => props.noteId,
  () => {
    void loadComments()
  },
)

onMounted(() => {
  void loadComments()
})
</script>

<template>
  <section class="comments-section">
    <div class="comments-header">
      <h2>评论区</h2>
      <span class="comments-count tabular-nums">{{ comments.length }} 条评论</span>
    </div>

    <div v-if="loggedIn" class="comment-editor">
      <div class="comment-editor-meta">
        <span>当前用户：{{ loginUser?.nickname?.trim() || loginUser?.username }}</span>
      </div>

      <el-input
        v-model="commentContent"
        type="textarea"
        :rows="3"
        maxlength="500"
        show-word-limit
        resize="none"
        placeholder="写下你的想法、补充或问题"
      />

      <div class="comment-editor-actions">
        <el-button type="primary" :loading="submitting" @click="handleSubmit">发布评论</el-button>
      </div>
    </div>

    <el-alert
      v-else
      title="登录后可发表评论"
      type="info"
      show-icon
      :closable="false"
      class="comment-login-tip"
    >
      <template #default>
        <div class="comment-login-actions">
          <a
            v-if="showWeChatQuickLogin"
            :href="wechatAuthorizeUrl"
            class="wechat-inline-login-btn"
            data-testid="comment-wechat-login-btn"
          >
            微信一键授权登录
          </a>
          <el-button
            :type="showWeChatQuickLogin ? 'default' : 'primary'"
            :plain="showWeChatQuickLogin"
            class="comment-login-action-btn"
            @click="goToLogin"
          >
            {{ showWeChatQuickLogin ? '账号登录' : '前往登录' }}
          </el-button>
        </div>
      </template>
    </el-alert>

    <el-skeleton v-if="loading" :rows="4" animated />

    <el-alert
      v-else-if="errorMessage"
      type="error"
      show-icon
      :closable="false"
    >
      <template #title>
        <div class="alert-row">
          <span>{{ errorMessage }}</span>
          <el-button size="small" type="primary" plain @click="loadComments">重新加载</el-button>
        </div>
      </template>
    </el-alert>

    <el-empty v-else-if="comments.length === 0" description="暂无评论，来发表第一条评论吧" />

    <div v-else class="comment-list">
      <article v-for="comment in comments" :key="comment.id" class="comment-item">
        <div class="comment-item-meta tabular-nums">
          <span class="comment-author">{{ comment.nickname?.trim() || comment.username }}</span>
          <span class="comment-time">{{ formatTime(comment.createTime) }}</span>
        </div>

        <p class="comment-content">{{ comment.content }}</p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.comments-section {
  min-width: 0;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  padding: 24px 28px;
  background: var(--app-surface);
}

.comments-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.comments-header h2 {
  margin: 0;
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
}

.comments-count {
  color: var(--app-muted);
  font-size: 13px;
  white-space: nowrap;
}

.comment-editor {
  padding-bottom: 20px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--app-border-soft);
}

.comment-editor-meta {
  margin-bottom: 8px;
  color: var(--app-muted);
  font-size: 13px;
}

.comment-editor-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}

.comment-login-tip {
  margin-bottom: 16px;
}

.comment-login-actions {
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

.comment-login-action-btn {
  border-radius: var(--radius-md);
}

.alert-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.comment-list {
  display: flex;
  flex-direction: column;
}

.comment-item {
  padding: 16px 0;
  border-bottom: 1px solid var(--app-border-soft);
}

.comment-item:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

.comment-item-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 6px;
  color: var(--app-muted);
  font-size: 13px;
}

.comment-author {
  color: var(--app-heading);
  font-weight: 600;
}

.comment-content {
  margin: 0;
  color: var(--app-text);
  font-size: 15px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 767px) {
  .comments-section {
    padding: 20px 16px;
  }

  .comment-editor-actions .el-button,
  .alert-row :deep(.el-button),
  .wechat-inline-login-btn,
  .comment-login-action-btn {
    min-height: var(--touch-target-min);
  }

  .comment-editor-actions .el-button {
    width: 100%;
  }
}
</style>
