import type { ComputedRef, Ref } from 'vue'
import { listCourse } from '@/api/course'
import { createNote, getNoteEditDetail, updateNote } from '@/api/noteEditor'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { Course } from '@/types/course'
import type { NoteDetail } from '@/types/note'
import { LOGIN_PAGE_URL, buildAuthPageUrl } from '@/utils/authRedirect'
import { pickMarkdownFile } from '@/utils/markdownFilePicker'
import { getMarkdownTitleFromFileName } from '@/utils/markdownImport'
import { NOTE_DETAIL_PAGE_URL, isValidPositiveId, switchToNotesTab } from '@/utils/navigation'
import {
  type MarkdownToolbarActionId,
  type TextSelectionRange,
  applyMarkdownToolbarAction,
} from '../utils/markdownToolbar'
import { markNoteDetailDirty } from '../utils/noteDetailDirty'
import { parsePositiveNoteId } from '../utils/noteDetailFormat'
import {
  DRAFT_AUTOSAVE_DELAY_MS,
  clearNoteEditorDraft,
  formatNoteEditorDraftStatus,
  loadNoteEditorDraft,
  saveNoteEditorDraft,
} from '../utils/noteEditorDraft'
import {
  type NoteEditorFieldErrors,
  type NoteEditorFormState,
  isNoteEditorContentDirty,
  sanitizeEditorErrorMessage,
  validateNoteEditorForm,
} from '../utils/noteEditorValidation'

export type NoteEditorMode = 'create' | 'edit'
export type NoteEditorTab = 'edit' | 'preview'

export interface NoteEditorContext {
  authStore: ReturnType<typeof useAuthStore>
  noteFilterStore: ReturnType<typeof useNoteFilterStore>
  mode: Ref<NoteEditorMode>
  editNoteId: Ref<number | null>
  initialCourseId: Ref<number | null>
  invalidId: Ref<boolean>
  needsLogin: Ref<boolean>
  activeTab: Ref<NoteEditorTab>
  courses: Ref<Course[]>
  coursesLoading: Ref<boolean>
  coursesError: Ref<string>
  courseWarning: Ref<string>
  editNote: Ref<NoteDetail | null>
  editLoading: Ref<boolean>
  editLoadError: Ref<string>
  editForbiddenOrNotFound: Ref<string>
  form: NoteEditorFormState
  fieldErrors: NoteEditorFieldErrors
  initialEditForm: Ref<NoteEditorFormState>
  submitError: Ref<string>
  draftPreservedNotice: Ref<boolean>
  submitting: Ref<boolean>
  importing: Ref<boolean>
  importedFileName: Ref<string>
  hasSavedDraft: Ref<boolean>
  hasUserSelectedCourse: Ref<boolean>
  draftBannerText: Ref<string>
  lastCursor: Ref<TextSelectionRange | null>
  textareaFocus: Ref<boolean>
  textareaSelectionStart: Ref<number>
  textareaSelectionEnd: Ref<number>
  currentUserId: ComputedRef<number | null>
  currentEditorUrl: ComputedRef<string>
  selectedCourse: ComputedRef<Course | null>
  hasPersistableDraftContent: ComputedRef<boolean>
  canNavigateBack: ComputedRef<boolean>
  isFormLocked: ComputedRef<boolean>
  disposed: boolean
  editorInitialized: boolean
  draftOwnerUserId: number | null
  autoLoginRedirectAttempted: boolean
  restoredDraftOnInit: boolean
  draftDirty: boolean
  suppressUnloadDraftFlush: boolean
  draftDebounceTimer: ReturnType<typeof setTimeout> | undefined
  coursesRequestSeq: number
  editDetailRequestSeq: number
  submitRequestSeq: number
  modalOpen: boolean
}

export function readEventValue(event: unknown): string {
  if (typeof event === 'string') {
    return event
  }
  if (typeof event !== 'object' || event === null) {
    return ''
  }
  const payload = event as { detail?: { value?: unknown }; target?: { value?: unknown } }
  const value = payload.detail?.value ?? payload.target?.value
  return typeof value === 'string' ? value : ''
}

function readSelectionDetail(
  event: unknown,
): { cursor?: unknown; selectionStart?: unknown; selectionEnd?: unknown } | null {
  if (typeof event !== 'object' || event === null) {
    return null
  }
  const payload = event as {
    detail?: { cursor?: unknown; selectionStart?: unknown; selectionEnd?: unknown }
    target?: { cursor?: unknown; selectionStart?: unknown; selectionEnd?: unknown }
  }
  return payload.detail ?? payload.target ?? null
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

export function readEventSelection(
  event: unknown,
  options: { allowCursorOnly: boolean },
): TextSelectionRange | null {
  const detail = readSelectionDetail(event)
  if (!detail) {
    return null
  }
  if (isNonNegativeFinite(detail.selectionStart)) {
    const safeStart = Math.floor(detail.selectionStart)
    const safeEnd = isNonNegativeFinite(detail.selectionEnd)
      ? Math.floor(detail.selectionEnd)
      : safeStart
    return { start: Math.min(safeStart, safeEnd), end: Math.max(safeStart, safeEnd) }
  }
  if (options.allowCursorOnly && isNonNegativeFinite(detail.cursor)) {
    const pos = Math.floor(detail.cursor)
    return { start: pos, end: pos }
  }
  return null
}

function showConfirmModal(options: {
  title: string
  content: string
  confirmText: string
  cancelText: string
  confirmColor: string
}): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    try {
      uni.showModal({
        ...options,
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      })
    } catch {
      resolve(false)
    }
  })
}

export function resolveSelectedCourseLabel(ctx: NoteEditorContext): string {
  if (ctx.selectedCourse.value) {
    return `${ctx.selectedCourse.value.name} · ${ctx.selectedCourse.value.department}`
  }
  if (ctx.mode.value === 'edit' && ctx.courses.value.length === 0) {
    return ctx.editNote.value?.courseName?.trim() || ''
  }
  return ''
}

export function resolvePreviewCourseLabel(ctx: NoteEditorContext): string {
  if (ctx.selectedCourse.value) {
    return ctx.selectedCourse.value.name
  }
  if (ctx.mode.value === 'edit') {
    return ctx.editNote.value?.courseName?.trim() || '未选择课程'
  }
  return '未选择课程'
}

export function checkCanNavigateBack(): boolean {
  if (typeof getCurrentPages !== 'function') {
    return false
  }
  try {
    return getCurrentPages().length > 1
  } catch {
    return false
  }
}

export function clearEditorDraftTimer(ctx: NoteEditorContext): void {
  if (ctx.draftDebounceTimer !== undefined) {
    clearTimeout(ctx.draftDebounceTimer)
    ctx.draftDebounceTimer = undefined
  }
}

function canFlushCreateDraft(ctx: NoteEditorContext, allowUnauthorizedFlush?: boolean): boolean {
  if (ctx.mode.value !== 'create' || !ctx.editorInitialized || ctx.needsLogin.value) {
    return false
  }
  if (!ctx.authStore.isLoggedIn && !allowUnauthorizedFlush) {
    return false
  }
  return !ctx.suppressUnloadDraftFlush
}

export function flushEditorDraftSave(
  ctx: NoteEditorContext,
  options?: { allowUnauthorizedFlush?: boolean },
): void {
  clearEditorDraftTimer(ctx)
  if (!canFlushCreateDraft(ctx, options?.allowUnauthorizedFlush)) {
    return
  }

  const ownerId = ctx.currentUserId.value ?? ctx.draftOwnerUserId
  if (!ctx.hasPersistableDraftContent.value) {
    if (ctx.hasSavedDraft.value) {
      clearNoteEditorDraft(ownerId)
    }
    ctx.hasSavedDraft.value = false
    ctx.draftBannerText.value = ''
    ctx.draftDirty = false
    return
  }

  const saved = saveNoteEditorDraft(ownerId, {
    title: ctx.form.title,
    content: ctx.form.content,
    courseId: ctx.form.courseId,
  })
  if (saved) {
    ctx.hasSavedDraft.value = true
    ctx.draftBannerText.value = formatNoteEditorDraftStatus(saved.savedAt, 'autosaved')
    ctx.draftDirty = false
  }
}

export function scheduleEditorDraftSave(ctx: NoteEditorContext): void {
  if (
    ctx.mode.value !== 'create' ||
    !ctx.editorInitialized ||
    ctx.needsLogin.value ||
    !ctx.authStore.isLoggedIn
  ) {
    return
  }
  ctx.draftDirty = true
  clearEditorDraftTimer(ctx)
  ctx.draftDebounceTimer = setTimeout(() => {
    ctx.draftDebounceTimer = undefined
    if (!ctx.disposed) {
      flushEditorDraftSave(ctx)
    }
  }, DRAFT_AUTOSAVE_DELAY_MS)
}

export function navigateEditorBackOrFallback(ctx: NoteEditorContext, fallbackUrl?: string): void {
  const useNotesFallback = () => {
    if (fallbackUrl) {
      try {
        uni.redirectTo({ url: fallbackUrl, fail: () => switchToNotesTab() })
        return
      } catch {
        // 回退笔记广场
      }
    }
    switchToNotesTab()
  }

  if (!ctx.canNavigateBack.value) {
    useNotesFallback()
    return
  }
  try {
    uni.navigateBack({ delta: 1, fail: useNotesFallback })
  } catch {
    useNotesFallback()
  }
}

export function redirectEditorToLogin(ctx: NoteEditorContext): void {
  if (ctx.disposed) {
    return
  }
  const targetUrl = ctx.currentEditorUrl.value
  ctx.authStore.setPendingRedirect(targetUrl)
  const onFail = () => {
    ctx.authStore.clearPendingRedirect()
    uni.showToast({ title: '暂时无法打开登录页，请稍后重试', icon: 'none' })
  }
  try {
    uni.navigateTo({ url: buildAuthPageUrl(LOGIN_PAGE_URL, targetUrl), fail: onFail })
  } catch {
    onFail()
  }
}

function applyEditorCourseResolution(ctx: NoteEditorContext): void {
  if (ctx.courses.value.length === 0) {
    return
  }

  if (ctx.form.courseId > 0) {
    const exists = ctx.courses.value.some((course) => course.id === ctx.form.courseId)
    if (!exists) {
      ctx.form.courseId = 0
      ctx.courseWarning.value =
        ctx.mode.value === 'edit'
          ? '原笔记所属课程已变更，请重新选择课程'
          : '原草稿课程已变更，请重新选择课程'
    }
    return
  }

  if (
    ctx.mode.value === 'create' &&
    !ctx.restoredDraftOnInit &&
    ctx.initialCourseId.value !== null &&
    ctx.courses.value.some((course) => course.id === ctx.initialCourseId.value)
  ) {
    ctx.form.courseId = ctx.initialCourseId.value
  }
}

function isActiveCoursesRequest(ctx: NoteEditorContext, reqSeq: number): boolean {
  return !ctx.disposed && reqSeq === ctx.coursesRequestSeq
}

function handleEditorCoursesLoadError(
  ctx: NoteEditorContext,
  reqSeq: number,
  error: unknown,
): void {
  if (!isActiveCoursesRequest(ctx, reqSeq)) {
    return
  }
  ctx.coursesError.value = sanitizeEditorErrorMessage(
    error instanceof Error ? error.message : '',
    '课程列表加载失败，点击重试',
  )
}

export async function loadEditorCourses(ctx: NoteEditorContext): Promise<boolean> {
  if (ctx.disposed) {
    return false
  }
  const reqSeq = ++ctx.coursesRequestSeq
  ctx.coursesLoading.value = true
  ctx.coursesError.value = ''

  try {
    const list = await listCourse({ silentError: true })
    if (!isActiveCoursesRequest(ctx, reqSeq)) {
      return false
    }
    ctx.courses.value = Array.isArray(list) ? list : []
    applyEditorCourseResolution(ctx)
    return true
  } catch (error) {
    handleEditorCoursesLoadError(ctx, reqSeq, error)
    return false
  } finally {
    if (isActiveCoursesRequest(ctx, reqSeq)) {
      ctx.coursesLoading.value = false
    }
  }
}

function applyLoadedEditDetail(ctx: NoteEditorContext, detail: NoteDetail): boolean {
  const currentUid = ctx.authStore.loginUser?.userId
  if (typeof currentUid !== 'number' || detail.userId !== currentUid) {
    ctx.editNote.value = null
    ctx.editForbiddenOrNotFound.value = '只能编辑自己发布的笔记'
    return false
  }

  ctx.editNote.value = detail
  ctx.form.courseId = detail.courseId
  ctx.form.title = detail.title
  ctx.form.content = detail.content
  ctx.initialEditForm.value = {
    courseId: detail.courseId,
    title: detail.title,
    content: detail.content,
  }
  ctx.lastCursor.value = { start: detail.content.length, end: detail.content.length }
  applyEditorCourseResolution(ctx)
  return true
}

function handleEditDetailLoadError(ctx: NoteEditorContext, error: unknown): void {
  const rawMessage = error instanceof Error ? error.message : ''
  if (!ctx.authStore.isLoggedIn || rawMessage === '登录已过期，请重新登录') {
    ctx.needsLogin.value = true
    ctx.editorInitialized = false
    return
  }

  ctx.editNote.value = null
  if (rawMessage.includes('不存在')) {
    ctx.editForbiddenOrNotFound.value = '未找到该笔记，可能已被删除'
    return
  }
  const isForbidden =
    rawMessage.includes('权限') ||
    rawMessage.includes('只能编辑') ||
    rawMessage === '没有权限访问该资源'
  if (isForbidden) {
    ctx.editForbiddenOrNotFound.value = '只能编辑自己发布的笔记'
    return
  }
  ctx.editLoadError.value = sanitizeEditorErrorMessage(rawMessage, '笔记内容加载失败，请检查网络后重试')
}

function isActiveEditDetailRequest(ctx: NoteEditorContext, reqSeq: number): boolean {
  return !ctx.disposed && reqSeq === ctx.editDetailRequestSeq
}

export async function loadEditorEditDetail(ctx: NoteEditorContext): Promise<boolean> {
  const targetId = ctx.editNoteId.value
  if (ctx.disposed || ctx.mode.value !== 'edit' || targetId === null) {
    return false
  }

  const reqSeq = ++ctx.editDetailRequestSeq
  ctx.editLoading.value = true
  ctx.editLoadError.value = ''
  ctx.editForbiddenOrNotFound.value = ''

  try {
    const detail = await getNoteEditDetail(targetId, { silentError: true })
    return isActiveEditDetailRequest(ctx, reqSeq) ? applyLoadedEditDetail(ctx, detail) : false
  } catch (error) {
    if (isActiveEditDetailRequest(ctx, reqSeq)) {
      handleEditDetailLoadError(ctx, error)
    }
    return false
  } finally {
    if (isActiveEditDetailRequest(ctx, reqSeq)) {
      ctx.editLoading.value = false
    }
  }
}

export function resetEditorRuntimeState(ctx: NoteEditorContext): void {
  ctx.editorInitialized = false
  ctx.draftOwnerUserId = null
  ctx.restoredDraftOnInit = false
  ctx.draftDirty = false
  ctx.suppressUnloadDraftFlush = false
  clearEditorDraftTimer(ctx)
  ctx.coursesRequestSeq += 1
  ctx.editDetailRequestSeq += 1
  ctx.submitRequestSeq += 1

  ctx.activeTab.value = 'edit'
  ctx.courses.value = []
  ctx.coursesLoading.value = false
  ctx.coursesError.value = ''
  ctx.courseWarning.value = ''
  ctx.editNote.value = null
  ctx.editLoading.value = false
  ctx.editLoadError.value = ''
  ctx.editForbiddenOrNotFound.value = ''
  ctx.form.courseId = 0
  ctx.form.title = ''
  ctx.form.content = ''
  ctx.fieldErrors.courseId = ''
  ctx.fieldErrors.title = ''
  ctx.fieldErrors.content = ''
  ctx.initialEditForm.value = { courseId: 0, title: '', content: '' }
  ctx.submitError.value = ''
  ctx.draftPreservedNotice.value = false
  ctx.submitting.value = false
  ctx.importing.value = false
  ctx.importedFileName.value = ''
  ctx.hasSavedDraft.value = false
  ctx.hasUserSelectedCourse.value = false
  ctx.draftBannerText.value = ''
  ctx.lastCursor.value = null
  ctx.textareaFocus.value = false
  ctx.textareaSelectionStart.value = -1
  ctx.textareaSelectionEnd.value = -1
}

function restoreCreateDraftOnInit(ctx: NoteEditorContext): void {
  const restored = loadNoteEditorDraft(ctx.currentUserId.value)
  if (!restored) {
    ctx.restoredDraftOnInit = false
    return
  }
  ctx.restoredDraftOnInit = true
  ctx.form.title = restored.title
  ctx.form.content = restored.content
  ctx.form.courseId = restored.courseId
  ctx.hasSavedDraft.value = true
  ctx.hasUserSelectedCourse.value = restored.courseId > 0
  ctx.draftBannerText.value = formatNoteEditorDraftStatus(restored.savedAt, 'restored')
  ctx.lastCursor.value =
    restored.content.length > 0
      ? { start: restored.content.length, end: restored.content.length }
      : null
}

function initializeAuthenticatedEditor(ctx: NoteEditorContext): void {
  if (ctx.disposed || ctx.editorInitialized || ctx.invalidId.value || !ctx.authStore.isLoggedIn) {
    return
  }
  ctx.editorInitialized = true
  ctx.draftOwnerUserId = ctx.currentUserId.value

  if (ctx.mode.value === 'create') {
    restoreCreateDraftOnInit(ctx)
    void loadEditorCourses(ctx)
    return
  }
  void Promise.all([loadEditorCourses(ctx), loadEditorEditDetail(ctx)])
}

function setNavigationBarTitleSafe(title: string): void {
  try {
    uni.setNavigationBarTitle({ title })
  } catch {
    // 测试或受限环境忽略导航栏标题设置
  }
}

export function handleEditorLoad(ctx: NoteEditorContext, options?: Record<string, unknown>): void {
  ctx.disposed = false
  ctx.autoLoginRedirectAttempted = false
  resetEditorRuntimeState(ctx)

  const rawId = options?.id
  const hasIdParam = rawId !== undefined && rawId !== null && String(rawId).trim().length > 0
  if (hasIdParam) {
    ctx.mode.value = 'edit'
    ctx.initialCourseId.value = null
    setNavigationBarTitleSafe('编辑笔记')
    const parsedId = parsePositiveNoteId(rawId)
    ctx.editNoteId.value = parsedId
    ctx.invalidId.value = parsedId === null
    if (parsedId === null) {
      ctx.needsLogin.value = false
      return
    }
  } else {
    ctx.mode.value = 'create'
    ctx.editNoteId.value = null
    ctx.invalidId.value = false
    ctx.initialCourseId.value = parsePositiveNoteId(options?.courseId)
    setNavigationBarTitleSafe('发布笔记')
  }

  ctx.authStore.hydrate()
  if (!ctx.authStore.isLoggedIn) {
    ctx.needsLogin.value = true
    if (!ctx.autoLoginRedirectAttempted) {
      ctx.autoLoginRedirectAttempted = true
      redirectEditorToLogin(ctx)
    }
    return
  }
  ctx.needsLogin.value = false
  initializeAuthenticatedEditor(ctx)
}

export function handleEditorShow(ctx: NoteEditorContext): void {
  if (ctx.disposed || ctx.invalidId.value) {
    return
  }
  ctx.authStore.hydrate()
  if (!ctx.authStore.isLoggedIn) {
    ctx.needsLogin.value = true
    return
  }
  ctx.needsLogin.value = false
  if (ctx.editorInitialized && ctx.currentUserId.value !== ctx.draftOwnerUserId) {
    resetEditorRuntimeState(ctx)
  }
  if (!ctx.editorInitialized) {
    initializeAuthenticatedEditor(ctx)
  }
}

export function handleEditorSwitchTab(ctx: NoteEditorContext, nextTab: NoteEditorTab): void {
  if (ctx.disposed || ctx.submitting.value || ctx.importing.value || nextTab === ctx.activeTab.value) {
    return
  }
  if (nextTab === 'preview') {
    ctx.textareaFocus.value = false
    ctx.textareaSelectionStart.value = -1
    ctx.textareaSelectionEnd.value = -1
    try {
      uni.hideKeyboard()
    } catch {
      // 忽略受限宿主环境收起键盘异常
    }
  }
  ctx.activeTab.value = nextTab
}

export function handleEditorCoursePickerChange(ctx: NoteEditorContext, event: unknown): void {
  if (ctx.isFormLocked.value || ctx.courses.value.length === 0) {
    return
  }
  const rawValue =
    typeof event === 'object' && event !== null
      ? (event as { detail?: { value?: unknown } }).detail?.value
      : event
  const index = Number(rawValue)
  const picked =
    Number.isInteger(index) && index >= 0 && index < ctx.courses.value.length
      ? ctx.courses.value[index]
      : undefined
  if (!picked) {
    return
  }

  ctx.form.courseId = picked.id
  ctx.hasUserSelectedCourse.value = true
  ctx.fieldErrors.courseId = ''
  ctx.courseWarning.value = ''
  ctx.submitError.value = ''
  ctx.draftPreservedNotice.value = false
  scheduleEditorDraftSave(ctx)
}

export function handleEditorToolbarAction(
  ctx: NoteEditorContext,
  actionId: MarkdownToolbarActionId,
): void {
  if (ctx.disposed || ctx.isFormLocked.value || ctx.activeTab.value !== 'edit') {
    return
  }
  const result = applyMarkdownToolbarAction(ctx.form.content, actionId, ctx.lastCursor.value)
  ctx.form.content = result.content
  ctx.lastCursor.value = result.selection
  ctx.textareaSelectionStart.value = result.selection.start
  ctx.textareaSelectionEnd.value = result.selection.end
  ctx.textareaFocus.value = true
  ctx.fieldErrors.content = ''
  ctx.submitError.value = ''
  ctx.draftPreservedNotice.value = false
  scheduleEditorDraftSave(ctx)
}

function applyImportedMarkdownFile(
  ctx: NoteEditorContext,
  fileName: string,
  content: string,
): void {
  ctx.form.content = content
  ctx.importedFileName.value = fileName
  ctx.lastCursor.value = { start: content.length, end: content.length }
  ctx.textareaSelectionStart.value = -1
  ctx.textareaSelectionEnd.value = -1
  ctx.fieldErrors.content = ''
  ctx.submitError.value = ''
  ctx.draftPreservedNotice.value = false

  let titleFilled = false
  if (!ctx.form.title.trim()) {
    const candidateTitle = getMarkdownTitleFromFileName(fileName)
    if (candidateTitle) {
      ctx.form.title = candidateTitle
      ctx.fieldErrors.title = ''
      titleFilled = true
    }
  }

  if (ctx.mode.value === 'create') {
    flushEditorDraftSave(ctx)
  }

  const toastTitle = titleFilled
    ? `已导入「${fileName}」内容，并已填入标题`
    : `已导入「${fileName}」内容`
  uni.showToast({ title: toastTitle, icon: 'none' })
}

async function confirmOverwriteImportedMarkdown(
  ctx: NoteEditorContext,
  fileName: string,
): Promise<boolean> {
  if (ctx.form.content.trim().length === 0) {
    return true
  }
  ctx.modalOpen = true
  const confirmed = await showConfirmModal({
    title: '覆盖确认',
    content: `当前编辑区已有正文内容，导入「${fileName}」将替换现有正文，是否继续？`,
    confirmText: '确认覆盖',
    cancelText: '保留原文',
    confirmColor: '#c96442',
  })
  ctx.modalOpen = false
  return confirmed && !ctx.disposed
}

async function processPickedMarkdownFile(
  ctx: NoteEditorContext,
  picked: Awaited<ReturnType<typeof pickMarkdownFile>>,
): Promise<boolean> {
  if (ctx.disposed || picked.status === 'cancelled') {
    return false
  }
  if (picked.status === 'error') {
    uni.showToast({
      title: sanitizeEditorErrorMessage(picked.message, '导入文件失败，请稍后重试'),
      icon: 'none',
    })
    return false
  }
  const canOverwrite = await confirmOverwriteImportedMarkdown(ctx, picked.fileName)
  if (!canOverwrite) {
    return false
  }
  applyImportedMarkdownFile(ctx, picked.fileName, picked.content)
  return true
}

export async function executeEditorImportMarkdown(ctx: NoteEditorContext): Promise<boolean> {
  const isBlocked =
    ctx.disposed || ctx.importing.value || ctx.submitting.value || ctx.editLoading.value || ctx.modalOpen
  if (isBlocked) {
    return false
  }
  ctx.importing.value = true
  try {
    const picked = await pickMarkdownFile()
    return await processPickedMarkdownFile(ctx, picked)
  } finally {
    ctx.modalOpen = false
    if (!ctx.disposed) {
      ctx.importing.value = false
    }
  }
}

function resetCreateFormAfterClearDraft(ctx: NoteEditorContext): void {
  clearEditorDraftTimer(ctx)
  ctx.draftDirty = false
  clearNoteEditorDraft(ctx.currentUserId.value)
  ctx.form.courseId = 0
  ctx.form.title = ''
  ctx.form.content = ''
  ctx.fieldErrors.courseId = ''
  ctx.fieldErrors.title = ''
  ctx.fieldErrors.content = ''
  ctx.courseWarning.value = ''
  ctx.submitError.value = ''
  ctx.draftPreservedNotice.value = false
  ctx.importedFileName.value = ''
  ctx.hasSavedDraft.value = false
  ctx.hasUserSelectedCourse.value = false
  ctx.draftBannerText.value = ''
  ctx.lastCursor.value = null
  ctx.textareaFocus.value = false
  ctx.textareaSelectionStart.value = -1
  ctx.textareaSelectionEnd.value = -1
}

export async function executeEditorClearDraft(ctx: NoteEditorContext): Promise<boolean> {
  if (
    ctx.disposed ||
    ctx.mode.value !== 'create' ||
    ctx.submitting.value ||
    ctx.importing.value ||
    ctx.modalOpen
  ) {
    return false
  }
  ctx.modalOpen = true
  const confirmed = await showConfirmModal({
    title: '清空草稿',
    content: '确定要清空当前本地草稿吗？清空后将无法恢复。',
    confirmText: '确认清空',
    cancelText: '继续保留',
    confirmColor: '#b53333',
  })
  ctx.modalOpen = false
  if (!confirmed || ctx.disposed) {
    return false
  }

  resetCreateFormAfterClearDraft(ctx)
  uni.showToast({ title: '已清空草稿', icon: 'none' })
  return true
}

function shouldFlushPendingDraft(ctx: NoteEditorContext): boolean {
  return ctx.draftDirty || ctx.hasSavedDraft.value || ctx.hasPersistableDraftContent.value
}

async function confirmDiscardEditChanges(ctx: NoteEditorContext): Promise<boolean> {
  if (!ctx.editNote.value || !isNoteEditorContentDirty(ctx.form, ctx.initialEditForm.value)) {
    return true
  }
  ctx.modalOpen = true
  const confirmed = await showConfirmModal({
    title: '放弃修改',
    content: '当前有未保存的修改，确认放弃并返回吗？',
    confirmText: '放弃修改',
    cancelText: '继续编辑',
    confirmColor: '#b53333',
  })
  ctx.modalOpen = false
  return confirmed && !ctx.disposed
}

function resolveEditBackFallbackUrl(editNoteId: number | null): string | undefined {
  return editNoteId !== null ? `${NOTE_DETAIL_PAGE_URL}?id=${editNoteId}` : undefined
}

export async function executeEditorCancelAndBack(ctx: NoteEditorContext): Promise<void> {
  if (ctx.disposed || ctx.submitting.value || ctx.importing.value || ctx.modalOpen) {
    return
  }
  if (ctx.mode.value === 'create') {
    if (shouldFlushPendingDraft(ctx)) {
      flushEditorDraftSave(ctx)
    }
    navigateEditorBackOrFallback(ctx)
    return
  }

  const canLeave = await confirmDiscardEditChanges(ctx)
  if (!canLeave) {
    return
  }
  navigateEditorBackOrFallback(ctx, resolveEditBackFallbackUrl(ctx.editNoteId.value))
}

function isEditorBaseSubmitBlocked(ctx: NoteEditorContext): boolean {
  return (
    ctx.disposed ||
    ctx.submitting.value ||
    ctx.importing.value ||
    ctx.needsLogin.value ||
    ctx.invalidId.value ||
    ctx.editLoading.value ||
    ctx.modalOpen
  )
}

function isEditorEditStateBlocked(ctx: NoteEditorContext): boolean {
  return (
    ctx.mode.value === 'edit' &&
    (!ctx.editNote.value || Boolean(ctx.editLoadError.value) || Boolean(ctx.editForbiddenOrNotFound.value))
  )
}

function canSubmitEditorForm(ctx: NoteEditorContext): boolean {
  return !isEditorBaseSubmitBlocked(ctx) && !isEditorEditStateBlocked(ctx)
}

function redirectAfterNoteCreated(createdId: number | undefined): void {
  if (!isValidPositiveId(createdId)) {
    switchToNotesTab()
    return
  }
  const detailUrl = `${NOTE_DETAIL_PAGE_URL}?id=${createdId}`
  try {
    uni.redirectTo({ url: detailUrl, fail: () => switchToNotesTab() })
  } catch {
    switchToNotesTab()
  }
}

async function submitCreateNoteFlow(
  ctx: NoteEditorContext,
  trimmedTitle: string,
  reqSeq: number,
): Promise<boolean> {
  flushEditorDraftSave(ctx)
  const created = await createNote(
    { title: trimmedTitle, content: ctx.form.content, courseId: ctx.form.courseId },
    { silentError: true },
  )
  if (ctx.disposed || reqSeq !== ctx.submitRequestSeq) {
    return false
  }

  ctx.suppressUnloadDraftFlush = true
  clearEditorDraftTimer(ctx)
  ctx.draftDirty = false
  clearNoteEditorDraft(ctx.currentUserId.value)
  ctx.hasSavedDraft.value = false
  ctx.draftBannerText.value = ''
  ctx.noteFilterStore.markNotesDirty()
  uni.showToast({ title: '笔记已发布', icon: 'none' })
  redirectAfterNoteCreated(created?.id)
  return true
}

async function submitUpdateNoteFlow(
  ctx: NoteEditorContext,
  trimmedTitle: string,
  reqSeq: number,
): Promise<boolean> {
  const targetId = ctx.editNoteId.value
  if (targetId === null) {
    return false
  }
  await updateNote(
    targetId,
    { title: trimmedTitle, content: ctx.form.content, courseId: ctx.form.courseId },
    { silentError: true },
  )
  if (ctx.disposed || reqSeq !== ctx.submitRequestSeq) {
    return false
  }
  ctx.noteFilterStore.markNotesDirty()
  markNoteDetailDirty(targetId)
  uni.showToast({ title: '修改已保存', icon: 'none' })
  navigateEditorBackOrFallback(ctx, `${NOTE_DETAIL_PAGE_URL}?id=${targetId}`)
  return true
}

function handleEditorSubmitError(ctx: NoteEditorContext, error: unknown): void {
  const rawMessage = error instanceof Error ? error.message : ''
  const isUnauthorized = !ctx.authStore.isLoggedIn || rawMessage === '登录已过期，请重新登录'
  if (isUnauthorized) {
    if (ctx.mode.value === 'create') {
      flushEditorDraftSave(ctx, { allowUnauthorizedFlush: true })
    }
    return
  }

  const isForbiddenStatus = rawMessage === '没有权限访问该资源'
  const fallback = ctx.mode.value === 'create' ? '发布笔记失败，请稍后重试' : '保存修改失败，请稍后重试'
  const safeMessage = sanitizeEditorErrorMessage(rawMessage, fallback)
  ctx.submitError.value = safeMessage
  ctx.draftPreservedNotice.value = true
  if (ctx.activeTab.value === 'preview') {
    ctx.activeTab.value = 'edit'
  }
  if (!isForbiddenStatus) {
    uni.showToast({ title: safeMessage, icon: 'none' })
  }
}

export async function executeEditorSubmit(ctx: NoteEditorContext): Promise<boolean> {
  if (!canSubmitEditorForm(ctx)) {
    return false
  }

  const validation = validateNoteEditorForm(ctx.form)
  if (!validation.valid) {
    ctx.fieldErrors.courseId = validation.errors.courseId
    ctx.fieldErrors.title = validation.errors.title
    ctx.fieldErrors.content = validation.errors.content
    if (ctx.activeTab.value === 'preview') {
      ctx.activeTab.value = 'edit'
    }
    uni.showToast({ title: validation.firstError, icon: 'none' })
    return false
  }

  ctx.submitting.value = true
  ctx.submitError.value = ''
  ctx.draftPreservedNotice.value = false
  const reqSeq = ++ctx.submitRequestSeq

  try {
    return ctx.mode.value === 'create'
      ? await submitCreateNoteFlow(ctx, validation.trimmedTitle, reqSeq)
      : await submitUpdateNoteFlow(ctx, validation.trimmedTitle, reqSeq)
  } catch (error) {
    if (!ctx.disposed && reqSeq === ctx.submitRequestSeq) {
      handleEditorSubmitError(ctx, error)
    }
    return false
  } finally {
    if (!ctx.disposed && reqSeq === ctx.submitRequestSeq) {
      ctx.submitting.value = false
    }
  }
}

export function handleEditorHide(ctx: NoteEditorContext): void {
  if (!ctx.disposed && !ctx.suppressUnloadDraftFlush && ctx.mode.value === 'create') {
    if (shouldFlushPendingDraft(ctx)) {
      flushEditorDraftSave(ctx)
    }
  }
}

export function handleEditorUnload(ctx: NoteEditorContext): void {
  if (ctx.disposed) {
    return
  }
  if (ctx.mode.value === 'create' && !ctx.suppressUnloadDraftFlush && shouldFlushPendingDraft(ctx)) {
    flushEditorDraftSave(ctx)
  }
  ctx.disposed = true
  clearEditorDraftTimer(ctx)
  ctx.coursesRequestSeq += 1
  ctx.editDetailRequestSeq += 1
  ctx.submitRequestSeq += 1
  ctx.submitting.value = false
  ctx.importing.value = false
  ctx.modalOpen = false
}
