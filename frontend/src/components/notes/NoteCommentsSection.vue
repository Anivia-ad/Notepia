<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { createComment, getNoteComments } from '@/api/comment'
import type { CommentItem } from '@/types/comment'
import { useAuthStore } from '@/stores/auth'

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
    comments.value = await getNoteComments(props.noteId)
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
    void router.push({
      path: '/login',
      query: {
        redirect: route.fullPath,
      },
    })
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
      <div>
        <h2>评论区</h2>
        <p>围绕这篇笔记展开讨论和补充。</p>
      </div>
      <span class="comments-count">{{ comments.length }} 条评论</span>
    </div>

    <div v-if="loggedIn" class="comment-editor">
      <div class="comment-editor-meta">
        <span>当前用户：{{ loginUser?.nickname?.trim() || loginUser?.username }}</span>
      </div>

      <el-input
        v-model="commentContent"
        type="textarea"
        :rows="4"
        maxlength="500"
        show-word-limit
        resize="none"
        placeholder="写下你的想法、补充或问题"
      />

      <div class="comment-editor-actions">
        <el-button type="primary" :loading="submitting" @click="handleSubmit"> 发布评论 </el-button>
      </div>
    </div>

    <el-alert
      v-else
      title="登录后可发表评论"
      type="info"
      show-icon
      :closable="false"
      class="comment-login-tip"
    />

    <el-skeleton v-if="loading" :rows="4" animated />

    <el-alert
      v-else-if="errorMessage"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
    />

    <el-empty v-else-if="comments.length === 0" description="暂无评论，来发表第一条评论吧" />

    <div v-else class="comment-list">
      <article v-for="comment in comments" :key="comment.id" class="comment-card">
        <div class="comment-card-meta">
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
  margin-top: 32px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 28px 24px 24px;
  background: var(--app-surface);
  box-shadow: var(--app-shadow-soft);
}

.comments-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.comments-header h2 {
  margin: 0;
  color: var(--app-heading);
  font-size: 24px;
  font-weight: 700;
}

.comments-header p {
  margin: 8px 0 0;
  color: var(--app-muted);
  font-size: 14px;
}

.comments-count {
  color: var(--app-muted);
  font-size: 14px;
  white-space: nowrap;
}

.comment-editor {
  margin-bottom: 24px;
}

.comment-editor-meta {
  margin-bottom: 10px;
  color: var(--app-subtle);
  font-size: 14px;
}

.comment-editor-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.comment-login-tip {
  margin-bottom: 24px;
}

.comment-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.comment-card {
  border: 1px solid var(--app-border);
  border-radius: 8px;
  padding: 16px 18px;
  background: var(--app-surface-soft);
}

.comment-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 10px;
  color: var(--app-muted);
  font-size: 13px;
}

.comment-author {
  color: var(--app-heading);
  font-weight: 700;
}

.comment-content {
  margin: 0;
  color: var(--app-text);
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 760px) {
  .comments-section {
    padding: 20px 16px;
  }

  .comments-header {
    flex-direction: column;
  }

  .comments-count {
    white-space: normal;
  }
}
</style>
