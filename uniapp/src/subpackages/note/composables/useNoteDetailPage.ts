import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'
import { createComment, getNoteComments } from '@/api/comment'
import { getNoteDetail } from '@/api/note'
import { useAuthStore } from '@/stores/auth'
import type { CommentItem } from '@/types/comment'
import type { NoteDetail } from '@/types/note'
import { LOGIN_PAGE_URL, buildAuthPageUrl, getCurrentPageRedirectPath } from '@/utils/authRedirect'
import { formatAuthorName, formatCompactNumber } from '@/utils/format'
import { buildNoteEditorUrl, isValidPositiveId, switchToNotesTab } from '@/utils/navigation'
import {
  COMMENT_MAX_LENGTH,
  getCommentDraftLength,
  validateCommentContent,
} from '../utils/commentValidation'
import { consumeNoteDetailDirty, markNoteDetailDirty } from '../utils/noteDetailDirty'
import {
  formatDetailDateTime,
  formatEditedBadge,
  getAvatarInitial,
  parsePositiveNoteId,
  sanitizeUserFacingMessage,
} from '../utils/noteDetailFormat'

export const ACTION_LOCK_DURATION_MS = 500

function isNoteNotFoundError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false
  }
  return error.message.includes('不存在')
}

function appendCommentFallback(list: CommentItem[], item: CommentItem): CommentItem[] {
  if (typeof item?.id !== 'number') {
    return list
  }
  if (list.some((existing) => existing.id === item.id)) {
    return list
  }
  return [...list, item]
}

export function useNoteDetailPage() {
  const authStore = useAuthStore()

  const noteId = ref<number | null>(null)
  const invalidId = ref(false)
  const note = ref<NoteDetail | null>(null)
  const detailLoading = ref(false)
  const detailError = ref('')
  const detailNotFound = ref(false)

  const comments = ref<CommentItem[]>([])
  const commentsLoading = ref(false)
  const commentsError = ref('')

  const commentDraft = ref('')
  const commentSubmitting = ref(false)
  const commentSubmitError = ref('')
  const commentDraftPreservedNotice = ref(false)

  const actionLocked = ref(false)

  let initialized = false
  let disposed = false
  let loginModalOpen = false
  let detailRequestSeq = 0
  let commentsRequestSeq = 0
  let submitRequestSeq = 0
  let actionLockTimer: ReturnType<typeof setTimeout> | undefined

  function clearActionLockTimer(): void {
    if (actionLockTimer !== undefined) {
      clearTimeout(actionLockTimer)
      actionLockTimer = undefined
    }
  }

  function acquireActionLock(): boolean {
    if (disposed || actionLocked.value) {
      return false
    }
    actionLocked.value = true
    clearActionLockTimer()
    actionLockTimer = setTimeout(() => {
      actionLockTimer = undefined
      if (!disposed) {
        actionLocked.value = false
      }
    }, ACTION_LOCK_DURATION_MS)
    return true
  }

  const isLoggedIn = computed(() => authStore.isLoggedIn)
  const currentUserDisplayName = computed(() => authStore.displayName || '已登录同学')
  const isAuthor = computed(() =>
    Boolean(
      authStore.isLoggedIn &&
      note.value &&
      typeof authStore.loginUser?.userId === 'number' &&
      authStore.loginUser.userId === note.value.userId,
    ),
  )

  const canShowActionBar = computed(() =>
    Boolean(note.value && !detailNotFound.value && isLoggedIn.value),
  )
  const canShowEditAction = computed(() => isAuthor.value)

  const courseLabel = computed(() => note.value?.courseName?.trim() || '未分类课程')
  const authorName = computed(() => (note.value ? formatAuthorName(note.value) : '匿名同学'))
  const authorInitial = computed(() => getAvatarInitial(authorName.value))
  const formattedPublishTime = computed(() =>
    note.value ? formatDetailDateTime(note.value.createTime) : '',
  )
  const editedBadge = computed(() =>
    note.value ? formatEditedBadge(note.value.createTime, note.value.updateTime) : '',
  )
  const formattedViewCount = computed(() =>
    note.value ? formatCompactNumber(note.value.viewCount) : '0',
  )

  const draftLength = computed(() => getCommentDraftLength(commentDraft.value))
  const isDraftOverLimit = computed(() => draftLength.value > COMMENT_MAX_LENGTH)

  const canNavigateBack = computed(() => {
    if (typeof getCurrentPages !== 'function') {
      return false
    }
    try {
      return getCurrentPages().length > 1
    } catch {
      return false
    }
  })

  async function loadDetail(options?: { silentRefresh?: boolean }): Promise<boolean> {
    const targetId = noteId.value
    if (disposed || targetId === null) {
      return false
    }

    const silentRefresh = Boolean(options?.silentRefresh && note.value !== null)
    const reqSeq = ++detailRequestSeq
    if (!silentRefresh) {
      detailLoading.value = true
      detailError.value = ''
      detailNotFound.value = false
    }

    try {
      const data = await getNoteDetail(targetId, { silentError: true })
      if (disposed || reqSeq !== detailRequestSeq) {
        return false
      }
      note.value = data
      detailError.value = ''
      detailNotFound.value = false
      return true
    } catch (error) {
      if (disposed || reqSeq !== detailRequestSeq) {
        return false
      }
      if (isNoteNotFoundError(error)) {
        note.value = null
        detailNotFound.value = true
        detailError.value = sanitizeUserFacingMessage(
          error instanceof Error ? error.message : '',
          '未找到该笔记',
        )
      } else if (silentRefresh) {
        markNoteDetailDirty(targetId)
        uni.showToast({
          title: '刷新笔记失败，已保留当前内容',
          icon: 'none',
        })
      } else {
        note.value = null
        detailNotFound.value = false
        detailError.value = sanitizeUserFacingMessage(
          error instanceof Error ? error.message : '',
          '笔记详情加载失败，请检查网络后重试',
        )
      }
      return false
    } finally {
      if (!disposed && reqSeq === detailRequestSeq && !silentRefresh) {
        detailLoading.value = false
      }
    }
  }

  async function loadComments(): Promise<boolean> {
    const targetId = noteId.value
    if (disposed || targetId === null) {
      return false
    }

    const reqSeq = ++commentsRequestSeq
    commentsLoading.value = true
    commentsError.value = ''

    try {
      const list = await getNoteComments(targetId, { silentError: true })
      if (disposed || reqSeq !== commentsRequestSeq) {
        return false
      }
      comments.value = Array.isArray(list) ? list : []
      return true
    } catch (error) {
      if (disposed || reqSeq !== commentsRequestSeq) {
        return false
      }
      commentsError.value = sanitizeUserFacingMessage(
        error instanceof Error ? error.message : '',
        '评论加载失败，请检查网络后重试',
      )
      return false
    } finally {
      if (!disposed && reqSeq === commentsRequestSeq) {
        commentsLoading.value = false
      }
    }
  }

  async function loadDetailAndComments(): Promise<void> {
    await Promise.all([loadDetail(), loadComments()])
  }

  function handleLoad(options?: Record<string, unknown>): void {
    initialized = true
    authStore.hydrate()

    detailRequestSeq += 1
    commentsRequestSeq += 1
    submitRequestSeq += 1

    clearActionLockTimer()
    actionLocked.value = false
    loginModalOpen = false

    note.value = null
    detailLoading.value = false
    detailError.value = ''
    detailNotFound.value = false
    comments.value = []
    commentsLoading.value = false
    commentsError.value = ''
    commentDraft.value = ''
    commentSubmitting.value = false
    commentSubmitError.value = ''
    commentDraftPreservedNotice.value = false

    const parsedId = parsePositiveNoteId(options?.id)
    if (parsedId === null) {
      noteId.value = null
      invalidId.value = true
      return
    }

    noteId.value = parsedId
    invalidId.value = false
    consumeNoteDetailDirty(parsedId)
    void loadDetailAndComments()
  }

  function handleShow(): void {
    authStore.hydrate()
    if (!initialized || disposed || noteId.value === null || invalidId.value) {
      return
    }
    if (consumeNoteDetailDirty(noteId.value)) {
      void loadDetail({ silentRefresh: true })
    }
  }

  function handleRetryAll(): void {
    if (disposed || noteId.value === null || invalidId.value || detailLoading.value) {
      return
    }
    void loadDetailAndComments()
  }

  function handleRetryComments(): void {
    if (
      disposed ||
      noteId.value === null ||
      invalidId.value ||
      detailNotFound.value ||
      commentsLoading.value
    ) {
      return
    }
    void loadComments()
  }

  function handleGoBack(): void {
    if (canNavigateBack.value) {
      try {
        uni.navigateBack({
          delta: 1,
          fail: () => {
            switchToNotesTab()
          },
        })
      } catch {
        switchToNotesTab()
      }
      return
    }
    switchToNotesTab()
  }

  function handleRequestLoginForComment(): void {
    if (disposed || loginModalOpen) {
      return
    }

    loginModalOpen = true
    const releaseModalLock = () => {
      loginModalOpen = false
    }

    try {
      uni.showModal({
        title: '提示',
        content: '发表评论需要登录账号，是否前往登录？',
        confirmText: '去登录',
        cancelText: '取消',
        confirmColor: '#c96442',
        success: (res) => {
          releaseModalLock()
          if (!res.confirm || disposed) {
            return
          }
          const redirectPath =
            noteId.value !== null
              ? `/subpackages/note/detail?id=${noteId.value}`
              : (getCurrentPageRedirectPath() ?? '/pages/notes/index')
          authStore.setPendingRedirect(redirectPath)
          try {
            uni.navigateTo({
              url: buildAuthPageUrl(LOGIN_PAGE_URL, redirectPath),
              fail: () => {
                authStore.clearPendingRedirect()
                uni.showToast({
                  title: '暂时无法打开登录页，请稍后重试',
                  icon: 'none',
                })
              },
            })
          } catch {
            authStore.clearPendingRedirect()
            uni.showToast({
              title: '暂时无法打开登录页，请稍后重试',
              icon: 'none',
            })
          }
        },
        fail: releaseModalLock,
        complete: releaseModalLock,
      })
    } catch {
      releaseModalLock()
    }
  }

  function handleDraftChange(nextValue: string): void {
    commentDraft.value = nextValue
    commentSubmitError.value = ''
    commentDraftPreservedNotice.value = false
  }

  async function refreshCommentsWithFallback(createdItem: CommentItem): Promise<void> {
    const targetId = noteId.value
    if (disposed || targetId === null) {
      return
    }

    const reqSeq = ++commentsRequestSeq
    try {
      const list = await getNoteComments(targetId, { silentError: true })
      if (disposed || reqSeq !== commentsRequestSeq) {
        return
      }
      comments.value = Array.isArray(list)
        ? list
        : appendCommentFallback(comments.value, createdItem)
      commentsError.value = ''
    } catch {
      if (disposed || reqSeq !== commentsRequestSeq) {
        return
      }
      comments.value = appendCommentFallback(comments.value, createdItem)
      commentsError.value = ''
    }
  }

  async function handleSubmitComment(): Promise<boolean> {
    if (
      disposed ||
      commentSubmitting.value ||
      noteId.value === null ||
      invalidId.value ||
      detailNotFound.value
    ) {
      return false
    }

    if (!authStore.isLoggedIn) {
      handleRequestLoginForComment()
      return false
    }

    const validation = validateCommentContent(commentDraft.value)
    if (!validation.valid) {
      commentSubmitError.value = validation.error
      commentDraftPreservedNotice.value = false
      return false
    }

    commentSubmitting.value = true
    commentSubmitError.value = ''
    commentDraftPreservedNotice.value = false

    const reqSeq = ++submitRequestSeq
    const targetNoteId = noteId.value

    try {
      const createdItem = await createComment(
        {
          noteId: targetNoteId,
          content: validation.trimmedContent,
        },
        { silentError: true },
      )

      if (disposed || reqSeq !== submitRequestSeq) {
        return false
      }

      commentDraft.value = ''
      commentSubmitError.value = ''
      commentDraftPreservedNotice.value = false
      uni.showToast({
        title: '已发布评论',
        icon: 'none',
      })

      await refreshCommentsWithFallback(createdItem)
      return true
    } catch (error) {
      if (disposed || reqSeq !== submitRequestSeq) {
        return false
      }

      const rawMessage = error instanceof Error ? error.message : ''
      const isAuthHandled =
        !authStore.isLoggedIn ||
        rawMessage === '登录已过期，请重新登录' ||
        rawMessage === '没有权限访问该资源'

      if (isAuthHandled) {
        return false
      }

      const safeMessage = sanitizeUserFacingMessage(rawMessage, '评论发布失败，请稍后重试')
      commentSubmitError.value = safeMessage
      commentDraftPreservedNotice.value = true
      uni.showToast({
        title: safeMessage,
        icon: 'none',
      })
      return false
    } finally {
      if (!disposed && reqSeq === submitRequestSeq) {
        commentSubmitting.value = false
      }
    }
  }

  function handleAiAssistantTap(): void {
    if (!canShowActionBar.value || !acquireActionLock()) {
      return
    }
    uni.showToast({
      title: 'AI 学习助手即将上线，敬请期待',
      icon: 'none',
    })
  }

  function handleEditNoteTap(): void {
    const targetId = noteId.value
    if (!canShowEditAction.value || !isValidPositiveId(targetId) || !acquireActionLock()) {
      return
    }
    try {
      uni.navigateTo({
        url: buildNoteEditorUrl({ id: targetId }),
        fail: () => {
          uni.showToast({
            title: '暂时无法打开编辑页，请稍后重试',
            icon: 'none',
          })
        },
      })
    } catch {
      uni.showToast({
        title: '暂时无法打开编辑页，请稍后重试',
        icon: 'none',
      })
    }
  }

  function handleUnload(): void {
    if (disposed) {
      return
    }
    disposed = true
    loginModalOpen = false
    clearActionLockTimer()
    actionLocked.value = false
    detailLoading.value = false
    commentsLoading.value = false
    commentSubmitting.value = false
  }

  if (getCurrentScope()) {
    onScopeDispose(handleUnload)
  }

  return {
    noteId,
    invalidId,
    note,
    detailLoading,
    detailError,
    detailNotFound,
    comments,
    commentsLoading,
    commentsError,
    commentDraft,
    commentSubmitting,
    commentSubmitError,
    commentDraftPreservedNotice,
    actionLocked,
    isLoggedIn,
    currentUserDisplayName,
    isAuthor,
    canShowActionBar,
    canShowEditAction,
    courseLabel,
    authorName,
    authorInitial,
    formattedPublishTime,
    editedBadge,
    formattedViewCount,
    draftLength,
    isDraftOverLimit,
    canNavigateBack,
    handleLoad,
    handleShow,
    handleRetryAll,
    handleRetryComments,
    handleGoBack,
    handleRequestLoginForComment,
    handleDraftChange,
    handleSubmitComment,
    handleAiAssistantTap,
    handleEditNoteTap,
    handleUnload,
  }
}
