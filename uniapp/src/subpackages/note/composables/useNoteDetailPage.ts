import { computed, getCurrentScope, onScopeDispose, ref, type Ref } from 'vue'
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

interface NoteDetailContext {
  authStore: ReturnType<typeof useAuthStore>
  noteId: Ref<number | null>
  invalidId: Ref<boolean>
  note: Ref<NoteDetail | null>
  detailLoading: Ref<boolean>
  detailError: Ref<string>
  detailNotFound: Ref<boolean>
  comments: Ref<CommentItem[]>
  commentsLoading: Ref<boolean>
  commentsError: Ref<string>
  commentDraft: Ref<string>
  commentSubmitting: Ref<boolean>
  commentSubmitError: Ref<string>
  commentDraftPreservedNotice: Ref<boolean>
  actionLocked: Ref<boolean>
  initialized: boolean
  disposed: boolean
  loginModalOpen: boolean
  detailRequestSeq: number
  commentsRequestSeq: number
  submitRequestSeq: number
  actionLockTimer: ReturnType<typeof setTimeout> | undefined
}

function isNoteNotFoundError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('不存在')
}

function appendCommentFallback(list: CommentItem[], item: CommentItem): CommentItem[] {
  if (typeof item?.id !== 'number' || list.some((existing) => existing.id === item.id)) {
    return list
  }
  return [...list, item]
}

function checkCanNavigateBack(): boolean {
  if (typeof getCurrentPages !== 'function') {
    return false
  }
  try {
    return getCurrentPages().length > 1
  } catch {
    return false
  }
}

function checkIsAuthor(ctx: NoteDetailContext): boolean {
  return Boolean(
    ctx.authStore.isLoggedIn &&
    ctx.note.value &&
    typeof ctx.authStore.loginUser?.userId === 'number' &&
    ctx.authStore.loginUser.userId === ctx.note.value.userId,
  )
}

function clearDetailActionLockTimer(ctx: NoteDetailContext): void {
  if (ctx.actionLockTimer !== undefined) {
    clearTimeout(ctx.actionLockTimer)
    ctx.actionLockTimer = undefined
  }
}

function acquireDetailActionLock(ctx: NoteDetailContext): boolean {
  if (ctx.disposed || ctx.actionLocked.value) {
    return false
  }
  ctx.actionLocked.value = true
  clearDetailActionLockTimer(ctx)
  ctx.actionLockTimer = setTimeout(() => {
    ctx.actionLockTimer = undefined
    if (!ctx.disposed) {
      ctx.actionLocked.value = false
    }
  }, ACTION_LOCK_DURATION_MS)
  return true
}

function handleDetailLoadError(
  ctx: NoteDetailContext,
  targetId: number,
  error: unknown,
  silentRefresh: boolean,
): void {
  const rawMessage = error instanceof Error ? error.message : ''
  if (isNoteNotFoundError(error)) {
    ctx.note.value = null
    ctx.detailNotFound.value = true
    ctx.detailError.value = sanitizeUserFacingMessage(rawMessage, '未找到该笔记')
    return
  }
  if (silentRefresh) {
    markNoteDetailDirty(targetId)
    uni.showToast({ title: '刷新笔记失败，已保留当前内容', icon: 'none' })
    return
  }
  ctx.note.value = null
  ctx.detailNotFound.value = false
  ctx.detailError.value = sanitizeUserFacingMessage(rawMessage, '笔记详情加载失败，请检查网络后重试')
}

function isActiveDetailRequest(ctx: NoteDetailContext, reqSeq: number): boolean {
  return !ctx.disposed && reqSeq === ctx.detailRequestSeq
}

function isActiveCommentsRequest(ctx: NoteDetailContext, reqSeq: number): boolean {
  return !ctx.disposed && reqSeq === ctx.commentsRequestSeq
}

function prepareDetailLoadingState(ctx: NoteDetailContext, silentRefresh: boolean): void {
  if (!silentRefresh) {
    ctx.detailLoading.value = true
    ctx.detailError.value = ''
    ctx.detailNotFound.value = false
  }
}

async function loadDetailRecord(
  ctx: NoteDetailContext,
  options?: { silentRefresh?: boolean },
): Promise<boolean> {
  const targetId = ctx.noteId.value
  if (ctx.disposed || targetId === null) {
    return false
  }

  const silentRefresh = Boolean(options?.silentRefresh && ctx.note.value !== null)
  const reqSeq = ++ctx.detailRequestSeq
  prepareDetailLoadingState(ctx, silentRefresh)

  try {
    const data = await getNoteDetail(targetId, { silentError: true })
    if (!isActiveDetailRequest(ctx, reqSeq)) {
      return false
    }
    ctx.note.value = data
    ctx.detailError.value = ''
    ctx.detailNotFound.value = false
    return true
  } catch (error) {
    if (isActiveDetailRequest(ctx, reqSeq)) {
      handleDetailLoadError(ctx, targetId, error, silentRefresh)
    }
    return false
  } finally {
    if (isActiveDetailRequest(ctx, reqSeq) && !silentRefresh) {
      ctx.detailLoading.value = false
    }
  }
}

function applyCommentsLoadError(ctx: NoteDetailContext, error: unknown): void {
  ctx.commentsError.value = sanitizeUserFacingMessage(
    error instanceof Error ? error.message : '',
    '评论加载失败，请检查网络后重试',
  )
}

async function loadDetailComments(ctx: NoteDetailContext): Promise<boolean> {
  const targetId = ctx.noteId.value
  if (ctx.disposed || targetId === null) {
    return false
  }

  const reqSeq = ++ctx.commentsRequestSeq
  ctx.commentsLoading.value = true
  ctx.commentsError.value = ''

  try {
    const list = await getNoteComments(targetId, { silentError: true })
    if (!isActiveCommentsRequest(ctx, reqSeq)) {
      return false
    }
    ctx.comments.value = Array.isArray(list) ? list : []
    return true
  } catch (error) {
    if (isActiveCommentsRequest(ctx, reqSeq)) {
      applyCommentsLoadError(ctx, error)
    }
    return false
  } finally {
    if (isActiveCommentsRequest(ctx, reqSeq)) {
      ctx.commentsLoading.value = false
    }
  }
}

function resetDetailStateForLoad(ctx: NoteDetailContext, options?: Record<string, unknown>): void {
  ctx.initialized = true
  ctx.authStore.hydrate()
  ctx.detailRequestSeq += 1
  ctx.commentsRequestSeq += 1
  ctx.submitRequestSeq += 1
  clearDetailActionLockTimer(ctx)
  ctx.actionLocked.value = false
  ctx.loginModalOpen = false

  ctx.note.value = null
  ctx.detailLoading.value = false
  ctx.detailError.value = ''
  ctx.detailNotFound.value = false
  ctx.comments.value = []
  ctx.commentsLoading.value = false
  ctx.commentsError.value = ''
  ctx.commentDraft.value = ''
  ctx.commentSubmitting.value = false
  ctx.commentSubmitError.value = ''
  ctx.commentDraftPreservedNotice.value = false

  const parsedId = parsePositiveNoteId(options?.id)
  if (parsedId === null) {
    ctx.noteId.value = null
    ctx.invalidId.value = true
    return
  }

  ctx.noteId.value = parsedId
  ctx.invalidId.value = false
  consumeNoteDetailDirty(parsedId)
  void Promise.all([loadDetailRecord(ctx), loadDetailComments(ctx)])
}

function handleDetailPageShow(ctx: NoteDetailContext): void {
  ctx.authStore.hydrate()
  if (!ctx.initialized || ctx.disposed || ctx.noteId.value === null || ctx.invalidId.value) {
    return
  }
  if (consumeNoteDetailDirty(ctx.noteId.value)) {
    void loadDetailRecord(ctx, { silentRefresh: true })
  }
}

function navigateDetailBack(canBack: boolean): void {
  if (!canBack) {
    switchToNotesTab()
    return
  }
  try {
    uni.navigateBack({ delta: 1, fail: () => switchToNotesTab() })
  } catch {
    switchToNotesTab()
  }
}

function navigateToLoginFromDetail(ctx: NoteDetailContext): void {
  const redirectPath =
    ctx.noteId.value !== null
      ? `/subpackages/note/detail?id=${ctx.noteId.value}`
      : (getCurrentPageRedirectPath() ?? '/pages/notes/index')
  ctx.authStore.setPendingRedirect(redirectPath)
  const onFail = () => {
    ctx.authStore.clearPendingRedirect()
    uni.showToast({ title: '暂时无法打开登录页，请稍后重试', icon: 'none' })
  }
  try {
    uni.navigateTo({ url: buildAuthPageUrl(LOGIN_PAGE_URL, redirectPath), fail: onFail })
  } catch {
    onFail()
  }
}

function openCommentLoginModal(ctx: NoteDetailContext): void {
  if (ctx.disposed || ctx.loginModalOpen) {
    return
  }
  ctx.loginModalOpen = true
  const releaseModalLock = () => {
    ctx.loginModalOpen = false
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
        if (res.confirm && !ctx.disposed) {
          navigateToLoginFromDetail(ctx)
        }
      },
      fail: releaseModalLock,
      complete: releaseModalLock,
    })
  } catch {
    releaseModalLock()
  }
}

async function refreshCommentsAfterCreate(
  ctx: NoteDetailContext,
  createdItem: CommentItem,
): Promise<void> {
  const targetId = ctx.noteId.value
  if (ctx.disposed || targetId === null) {
    return
  }
  const reqSeq = ++ctx.commentsRequestSeq
  try {
    const list = await getNoteComments(targetId, { silentError: true })
    if (ctx.disposed || reqSeq !== ctx.commentsRequestSeq) {
      return
    }
    ctx.comments.value = Array.isArray(list)
      ? list
      : appendCommentFallback(ctx.comments.value, createdItem)
    ctx.commentsError.value = ''
  } catch {
    if (!ctx.disposed && reqSeq === ctx.commentsRequestSeq) {
      ctx.comments.value = appendCommentFallback(ctx.comments.value, createdItem)
      ctx.commentsError.value = ''
    }
  }
}

function handleCommentSubmitError(ctx: NoteDetailContext, error: unknown): void {
  const rawMessage = error instanceof Error ? error.message : ''
  const isAuthHandled =
    !ctx.authStore.isLoggedIn ||
    rawMessage === '登录已过期，请重新登录' ||
    rawMessage === '没有权限访问该资源'
  if (isAuthHandled) {
    return
  }
  const safeMessage = sanitizeUserFacingMessage(rawMessage, '评论发布失败，请稍后重试')
  ctx.commentSubmitError.value = safeMessage
  ctx.commentDraftPreservedNotice.value = true
  uni.showToast({ title: safeMessage, icon: 'none' })
}

function canSubmitDetailComment(ctx: NoteDetailContext): boolean {
  return (
    !ctx.disposed &&
    !ctx.commentSubmitting.value &&
    ctx.noteId.value !== null &&
    !ctx.invalidId.value &&
    !ctx.detailNotFound.value
  )
}

function isActiveSubmitRequest(ctx: NoteDetailContext, reqSeq: number): boolean {
  return !ctx.disposed && reqSeq === ctx.submitRequestSeq
}

async function applySubmittedCommentSuccess(
  ctx: NoteDetailContext,
  createdItem: CommentItem,
): Promise<boolean> {
  ctx.commentDraft.value = ''
  ctx.commentSubmitError.value = ''
  ctx.commentDraftPreservedNotice.value = false
  uni.showToast({ title: '已发布评论', icon: 'none' })
  await refreshCommentsAfterCreate(ctx, createdItem)
  return true
}

async function executeSubmitComment(ctx: NoteDetailContext): Promise<boolean> {
  if (!canSubmitDetailComment(ctx)) {
    return false
  }
  if (!ctx.authStore.isLoggedIn) {
    openCommentLoginModal(ctx)
    return false
  }

  const validation = validateCommentContent(ctx.commentDraft.value)
  if (!validation.valid) {
    ctx.commentSubmitError.value = validation.error
    ctx.commentDraftPreservedNotice.value = false
    return false
  }

  ctx.commentSubmitting.value = true
  ctx.commentSubmitError.value = ''
  ctx.commentDraftPreservedNotice.value = false
  const reqSeq = ++ctx.submitRequestSeq

  try {
    const createdItem = await createComment(
      { noteId: ctx.noteId.value as number, content: validation.trimmedContent },
      { silentError: true },
    )
    if (!isActiveSubmitRequest(ctx, reqSeq)) {
      return false
    }
    return applySubmittedCommentSuccess(ctx, createdItem)
  } catch (error) {
    if (isActiveSubmitRequest(ctx, reqSeq)) {
      handleCommentSubmitError(ctx, error)
    }
    return false
  } finally {
    if (isActiveSubmitRequest(ctx, reqSeq)) {
      ctx.commentSubmitting.value = false
    }
  }
}

function navigateToEditFromDetail(ctx: NoteDetailContext, canEdit: boolean): void {
  const targetId = ctx.noteId.value
  if (!canEdit || !isValidPositiveId(targetId) || !acquireDetailActionLock(ctx)) {
    return
  }
  const onFail = () => {
    uni.showToast({ title: '暂时无法打开编辑页，请稍后重试', icon: 'none' })
  }
  try {
    uni.navigateTo({ url: buildNoteEditorUrl({ id: targetId }), fail: onFail })
  } catch {
    onFail()
  }
}

function handleDetailUnload(ctx: NoteDetailContext): void {
  if (ctx.disposed) {
    return
  }
  ctx.disposed = true
  ctx.loginModalOpen = false
  clearDetailActionLockTimer(ctx)
  ctx.actionLocked.value = false
  ctx.detailLoading.value = false
  ctx.commentsLoading.value = false
  ctx.commentSubmitting.value = false
}

function checkCanShowActionBar(ctx: NoteDetailContext, loggedIn: boolean): boolean {
  return Boolean(ctx.note.value && !ctx.detailNotFound.value && loggedIn)
}

function resolveDetailCourseLabel(note: NoteDetail | null): string {
  return note?.courseName?.trim() || '未分类课程'
}

function resolveDetailAuthorName(note: NoteDetail | null): string {
  return note ? formatAuthorName(note) : '匿名同学'
}

function resolveDetailPublishTime(note: NoteDetail | null): string {
  return note ? formatDetailDateTime(note.createTime) : ''
}

function resolveDetailEditedBadge(note: NoteDetail | null): string {
  return note ? formatEditedBadge(note.createTime, note.updateTime) : ''
}

function resolveDetailViewCount(note: NoteDetail | null): string {
  return note ? formatCompactNumber(note.viewCount) : '0'
}

function retryDetailAll(ctx: NoteDetailContext): void {
  if (!ctx.disposed && ctx.noteId.value !== null && !ctx.invalidId.value && !ctx.detailLoading.value) {
    void Promise.all([loadDetailRecord(ctx), loadDetailComments(ctx)])
  }
}

function retryDetailCommentsOnly(ctx: NoteDetailContext): void {
  const canRetry =
    !ctx.disposed &&
    ctx.noteId.value !== null &&
    !ctx.invalidId.value &&
    !ctx.detailNotFound.value &&
    !ctx.commentsLoading.value
  if (canRetry) {
    void loadDetailComments(ctx)
  }
}

function updateDetailCommentDraft(ctx: NoteDetailContext, nextValue: string): void {
  ctx.commentDraft.value = nextValue
  ctx.commentSubmitError.value = ''
  ctx.commentDraftPreservedNotice.value = false
}

function triggerDetailAiAssistant(ctx: NoteDetailContext, canShow: boolean): void {
  if (canShow && acquireDetailActionLock(ctx)) {
    uni.showToast({ title: 'AI 学习助手即将上线，敬请期待', icon: 'none' })
  }
}

export function useNoteDetailPage() {
  const ctx: NoteDetailContext = {
    authStore: useAuthStore(),
    noteId: ref<number | null>(null),
    invalidId: ref(false),
    note: ref<NoteDetail | null>(null),
    detailLoading: ref(false),
    detailError: ref(''),
    detailNotFound: ref(false),
    comments: ref<CommentItem[]>([]),
    commentsLoading: ref(false),
    commentsError: ref(''),
    commentDraft: ref(''),
    commentSubmitting: ref(false),
    commentSubmitError: ref(''),
    commentDraftPreservedNotice: ref(false),
    actionLocked: ref(false),
    initialized: false,
    disposed: false,
    loginModalOpen: false,
    detailRequestSeq: 0,
    commentsRequestSeq: 0,
    submitRequestSeq: 0,
    actionLockTimer: undefined,
  }

  const isLoggedIn = computed(() => ctx.authStore.isLoggedIn)
  const currentUserDisplayName = computed(() => ctx.authStore.displayName || '已登录同学')
  const isAuthor = computed(() => checkIsAuthor(ctx))
  const canShowActionBar = computed(() => checkCanShowActionBar(ctx, isLoggedIn.value))
  const canShowEditAction = computed(() => isAuthor.value)
  const courseLabel = computed(() => resolveDetailCourseLabel(ctx.note.value))
  const authorName = computed(() => resolveDetailAuthorName(ctx.note.value))
  const authorInitial = computed(() => getAvatarInitial(authorName.value))
  const formattedPublishTime = computed(() => resolveDetailPublishTime(ctx.note.value))
  const editedBadge = computed(() => resolveDetailEditedBadge(ctx.note.value))
  const formattedViewCount = computed(() => resolveDetailViewCount(ctx.note.value))
  const draftLength = computed(() => getCommentDraftLength(ctx.commentDraft.value))
  const isDraftOverLimit = computed(() => draftLength.value > COMMENT_MAX_LENGTH)
  const canNavigateBack = computed(() => checkCanNavigateBack())

  if (getCurrentScope()) {
    onScopeDispose(() => handleDetailUnload(ctx))
  }

  return {
    noteId: ctx.noteId,
    invalidId: ctx.invalidId,
    note: ctx.note,
    detailLoading: ctx.detailLoading,
    detailError: ctx.detailError,
    detailNotFound: ctx.detailNotFound,
    comments: ctx.comments,
    commentsLoading: ctx.commentsLoading,
    commentsError: ctx.commentsError,
    commentDraft: ctx.commentDraft,
    commentSubmitting: ctx.commentSubmitting,
    commentSubmitError: ctx.commentSubmitError,
    commentDraftPreservedNotice: ctx.commentDraftPreservedNotice,
    actionLocked: ctx.actionLocked,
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
    handleLoad: (options?: Record<string, unknown>) => resetDetailStateForLoad(ctx, options),
    handleShow: () => handleDetailPageShow(ctx),
    handleRetryAll: () => retryDetailAll(ctx),
    handleRetryComments: () => retryDetailCommentsOnly(ctx),
    handleGoBack: () => navigateDetailBack(canNavigateBack.value),
    handleRequestLoginForComment: () => openCommentLoginModal(ctx),
    handleDraftChange: (nextValue: string) => updateDetailCommentDraft(ctx, nextValue),
    handleSubmitComment: () => executeSubmitComment(ctx),
    handleAiAssistantTap: () => triggerDetailAiAssistant(ctx, canShowActionBar.value),
    handleEditNoteTap: () => navigateToEditFromDetail(ctx, canShowEditAction.value),
    handleUnload: () => handleDetailUnload(ctx),
  }
}
