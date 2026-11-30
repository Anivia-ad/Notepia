import { computed, getCurrentScope, onScopeDispose, reactive, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { Course } from '@/types/course'
import type { NoteDetail } from '@/types/note'
import { buildNoteEditorUrl } from '@/utils/navigation'
import type { MarkdownToolbarActionId, TextSelectionRange } from '../utils/markdownToolbar'
import { getAvatarInitial } from '../utils/noteDetailFormat'
import {
  NOTE_TITLE_MAX_LENGTH,
  type NoteEditorFieldErrors,
  type NoteEditorFormState,
  getNoteTitleLength,
} from '../utils/noteEditorValidation'
import {
  type NoteEditorContext,
  type NoteEditorMode,
  type NoteEditorTab,
  checkCanNavigateBack,
  executeEditorCancelAndBack,
  executeEditorClearDraft,
  executeEditorImportMarkdown,
  executeEditorSubmit,
  handleEditorCoursePickerChange,
  handleEditorHide,
  handleEditorLoad,
  handleEditorShow,
  handleEditorSwitchTab,
  handleEditorToolbarAction,
  handleEditorUnload,
  loadEditorCourses,
  loadEditorEditDetail,
  navigateEditorBackOrFallback,
  readEventSelection,
  readEventValue,
  redirectEditorToLogin,
  resolvePreviewCourseLabel,
  resolveSelectedCourseLabel,
  scheduleEditorDraftSave,
} from './useNoteEditorHelpers'

export type { NoteEditorMode, NoteEditorTab }

function applyTitleInput(ctx: NoteEditorContext, event: unknown): void {
  if (ctx.isFormLocked.value) {
    return
  }
  ctx.form.title = readEventValue(event)
  ctx.fieldErrors.title = ''
  ctx.submitError.value = ''
  ctx.draftPreservedNotice.value = false
  scheduleEditorDraftSave(ctx)
}

function applyTextareaInput(ctx: NoteEditorContext, event: unknown): void {
  if (ctx.isFormLocked.value) {
    return
  }
  ctx.form.content = readEventValue(event)
  ctx.fieldErrors.content = ''
  ctx.submitError.value = ''
  ctx.draftPreservedNotice.value = false
  ctx.textareaSelectionStart.value = -1
  ctx.textareaSelectionEnd.value = -1
  const cursor = readEventSelection(event, { allowCursorOnly: true })
  if (cursor) {
    ctx.lastCursor.value = cursor
  }
  scheduleEditorDraftSave(ctx)
}

function applyTextareaBlur(ctx: NoteEditorContext, event: unknown): void {
  ctx.textareaFocus.value = false
  ctx.textareaSelectionStart.value = -1
  ctx.textareaSelectionEnd.value = -1
  const selection = readEventSelection(event, { allowCursorOnly: true })
  if (selection) {
    ctx.lastCursor.value = selection
  }
}

function resolveCurrentEditorUrl(
  mode: NoteEditorMode,
  editNoteId: number | null,
  initialCourseId: number | null,
): string {
  return buildNoteEditorUrl({
    id: mode === 'edit' ? editNoteId : undefined,
    courseId: mode === 'create' ? initialCourseId : undefined,
  })
}

function findSelectedCourse(courses: Course[], courseId: number): Course | null {
  return courses.find((course) => course.id === courseId) ?? null
}

function checkHasPersistableDraftContent(
  form: NoteEditorFormState,
  hasUserSelectedCourse: boolean,
): boolean {
  return (
    form.title.trim().length > 0 ||
    form.content.trim().length > 0 ||
    (hasUserSelectedCourse && form.courseId > 0)
  )
}

function resolveSelectedCourseIndex(courses: Course[], courseId: number): number {
  const matchedIndex = courses.findIndex((course) => course.id === courseId)
  return matchedIndex >= 0 ? matchedIndex : 0
}

function formatEditorCourseLabels(courses: Course[]): string[] {
  return courses.map((course) => `${course.name} · ${course.department}`)
}

function resolvePreviewTitleText(title: string): string {
  return title.trim() || '未命名笔记'
}

function checkCanShowClearDraftAction(
  mode: NoteEditorMode,
  hasSavedDraft: boolean,
  draftBannerText: string,
  hasPersistableDraftContent: boolean,
): boolean {
  return (
    mode === 'create' &&
    (hasSavedDraft || Boolean(draftBannerText) || hasPersistableDraftContent)
  )
}

function requestEditorLoginIfActive(ctx: NoteEditorContext): void {
  if (!ctx.disposed) {
    redirectEditorToLogin(ctx)
  }
}

function retryEditorCoursesIfIdle(ctx: NoteEditorContext): void {
  if (!ctx.disposed && !ctx.coursesLoading.value) {
    void loadEditorCourses(ctx)
  }
}

function retryEditorEditDetailIfIdle(ctx: NoteEditorContext): void {
  if (ctx.disposed || ctx.mode.value !== 'edit' || ctx.editLoading.value) {
    return
  }
  void Promise.all([
    ctx.courses.value.length === 0 ? loadEditorCourses(ctx) : Promise.resolve(true),
    loadEditorEditDetail(ctx),
  ])
}

export function useNoteEditorPage() {
  const mode = ref<NoteEditorMode>('create')
  const editNoteId = ref<number | null>(null)
  const initialCourseId = ref<number | null>(null)
  const courses = ref<Course[]>([])
  const editNote = ref<NoteDetail | null>(null)
  const editLoading = ref(false)
  const submitting = ref(false)
  const importing = ref(false)
  const form = reactive<NoteEditorFormState>({ courseId: 0, title: '', content: '' })
  const hasSavedDraft = ref(false)
  const hasUserSelectedCourse = ref(false)
  const draftBannerText = ref('')

  const authStore = useAuthStore()
  const currentUserId = computed(() => authStore.loginUser?.userId ?? null)
  const currentEditorUrl = computed(() =>
    resolveCurrentEditorUrl(mode.value, editNoteId.value, initialCourseId.value),
  )
  const selectedCourse = computed(() => findSelectedCourse(courses.value, form.courseId))
  const hasPersistableDraftContent = computed(() =>
    checkHasPersistableDraftContent(form, hasUserSelectedCourse.value),
  )
  const canNavigateBack = computed(() => checkCanNavigateBack())
  const isFormLocked = computed(() => submitting.value || importing.value || editLoading.value)

  const ctx: NoteEditorContext = {
    authStore,
    noteFilterStore: useNoteFilterStore(),
    mode,
    editNoteId,
    initialCourseId,
    invalidId: ref(false),
    needsLogin: ref(false),
    activeTab: ref<NoteEditorTab>('edit'),
    courses,
    coursesLoading: ref(false),
    coursesError: ref(''),
    courseWarning: ref(''),
    editNote,
    editLoading,
    editLoadError: ref(''),
    editForbiddenOrNotFound: ref(''),
    form,
    fieldErrors: reactive<NoteEditorFieldErrors>({ courseId: '', title: '', content: '' }),
    initialEditForm: ref<NoteEditorFormState>({ courseId: 0, title: '', content: '' }),
    submitError: ref(''),
    draftPreservedNotice: ref(false),
    submitting,
    importing,
    importedFileName: ref(''),
    hasSavedDraft,
    hasUserSelectedCourse,
    draftBannerText,
    lastCursor: ref<TextSelectionRange | null>(null),
    textareaFocus: ref(false),
    textareaSelectionStart: ref(-1),
    textareaSelectionEnd: ref(-1),
    currentUserId,
    currentEditorUrl,
    selectedCourse,
    hasPersistableDraftContent,
    canNavigateBack,
    isFormLocked,
    disposed: false,
    editorInitialized: false,
    draftOwnerUserId: null,
    autoLoginRedirectAttempted: false,
    restoredDraftOnInit: false,
    draftDirty: false,
    suppressUnloadDraftFlush: false,
    draftDebounceTimer: undefined,
    coursesRequestSeq: 0,
    editDetailRequestSeq: 0,
    submitRequestSeq: 0,
    modalOpen: false,
  }

  const currentUserDisplayName = computed(() => authStore.displayName || '已登录同学')
  const authorInitial = computed(() => getAvatarInitial(currentUserDisplayName.value))
  const titleLength = computed(() => getNoteTitleLength(form.title))
  const isTitleOverLimit = computed(() => titleLength.value > NOTE_TITLE_MAX_LENGTH)
  const contentLength = computed(() => form.content.length)
  const courseLabels = computed(() => formatEditorCourseLabels(courses.value))
  const selectedCourseIndex = computed(() =>
    resolveSelectedCourseIndex(courses.value, form.courseId),
  )
  const selectedCourseLabel = computed(() => resolveSelectedCourseLabel(ctx))
  const previewCourseLabel = computed(() => resolvePreviewCourseLabel(ctx))
  const previewTitle = computed(() => resolvePreviewTitleText(form.title))
  const canShowClearDraftAction = computed(() =>
    checkCanShowClearDraftAction(
      mode.value,
      hasSavedDraft.value,
      draftBannerText.value,
      hasPersistableDraftContent.value,
    ),
  )

  if (getCurrentScope()) {
    onScopeDispose(() => handleEditorUnload(ctx))
  }

  return {
    mode,
    editNoteId,
    invalidId: ctx.invalidId,
    needsLogin: ctx.needsLogin,
    activeTab: ctx.activeTab,
    courses,
    coursesLoading: ctx.coursesLoading,
    coursesError: ctx.coursesError,
    courseWarning: ctx.courseWarning,
    editNote,
    editLoading,
    editLoadError: ctx.editLoadError,
    editForbiddenOrNotFound: ctx.editForbiddenOrNotFound,
    form,
    fieldErrors: ctx.fieldErrors,
    submitError: ctx.submitError,
    draftPreservedNotice: ctx.draftPreservedNotice,
    submitting,
    importing,
    importedFileName: ctx.importedFileName,
    hasSavedDraft,
    draftBannerText,
    lastCursor: ctx.lastCursor,
    textareaFocus: ctx.textareaFocus,
    textareaSelectionStart: ctx.textareaSelectionStart,
    textareaSelectionEnd: ctx.textareaSelectionEnd,
    currentUserDisplayName,
    authorInitial,
    titleLength,
    isTitleOverLimit,
    contentLength,
    courseLabels,
    selectedCourseIndex,
    selectedCourseLabel,
    previewCourseLabel,
    previewTitle,
    canShowClearDraftAction,
    canNavigateBack,
    isFormLocked,
    handleLoad: (options?: Record<string, unknown>) => handleEditorLoad(ctx, options),
    handleShow: () => handleEditorShow(ctx),
    handleHide: () => handleEditorHide(ctx),
    handleUnload: () => handleEditorUnload(ctx),
    handleRequestLogin: () => requestEditorLoginIfActive(ctx),
    handleRetryCourses: () => retryEditorCoursesIfIdle(ctx),
    handleRetryEditLoad: () => retryEditorEditDetailIfIdle(ctx),
    handleGoBack: () => navigateEditorBackOrFallback(ctx),
    handleSwitchTab: (nextTab: NoteEditorTab) => handleEditorSwitchTab(ctx, nextTab),
    handleCoursePickerChange: (event: unknown) => handleEditorCoursePickerChange(ctx, event),
    handleTitleInput: (event: unknown) => applyTitleInput(ctx, event),
    handleTextareaInput: (event: unknown) => applyTextareaInput(ctx, event),
    handleTextareaBlur: (event: unknown) => applyTextareaBlur(ctx, event),
    handleToolbarAction: (actionId: MarkdownToolbarActionId) =>
      handleEditorToolbarAction(ctx, actionId),
    handleImportMarkdown: () => executeEditorImportMarkdown(ctx),
    handleClearDraft: () => executeEditorClearDraft(ctx),
    handleCancelAndBack: () => executeEditorCancelAndBack(ctx),
    handleSubmit: () => executeEditorSubmit(ctx),
  }
}
