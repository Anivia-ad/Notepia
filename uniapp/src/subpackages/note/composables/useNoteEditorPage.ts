import { computed, getCurrentScope, onScopeDispose, reactive, ref } from 'vue'
import { listCourse } from '@/api/course'
import { createNote, getNoteEditDetail, updateNote } from '@/api/noteEditor'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { Course } from '@/types/course'
import type { NoteDetail } from '@/types/note'
import { LOGIN_PAGE_URL, buildAuthPageUrl } from '@/utils/authRedirect'
import { getMarkdownTitleFromFileName } from '@/utils/markdownImport'
import { pickMarkdownFile } from '@/utils/markdownFilePicker'
import {
  NOTE_DETAIL_PAGE_URL,
  buildNoteEditorUrl,
  isValidPositiveId,
  switchToNotesTab,
} from '@/utils/navigation'
import {
  type MarkdownToolbarActionId,
  type TextSelectionRange,
  applyMarkdownToolbarAction,
} from '../utils/markdownToolbar'
import { markNoteDetailDirty } from '../utils/noteDetailDirty'
import { getAvatarInitial, parsePositiveNoteId } from '../utils/noteDetailFormat'
import {
  DRAFT_AUTOSAVE_DELAY_MS,
  clearNoteEditorDraft,
  formatNoteEditorDraftStatus,
  loadNoteEditorDraft,
  saveNoteEditorDraft,
} from '../utils/noteEditorDraft'
import {
  NOTE_TITLE_MAX_LENGTH,
  type NoteEditorFieldErrors,
  type NoteEditorFormState,
  getNoteTitleLength,
  isNoteEditorContentDirty,
  sanitizeEditorErrorMessage,
  validateNoteEditorForm,
} from '../utils/noteEditorValidation'

export type NoteEditorMode = 'create' | 'edit'
export type NoteEditorTab = 'edit' | 'preview'

function readEventValue(event: unknown): string {
  if (typeof event === 'string') {
    return event
  }
  if (typeof event !== 'object' || event === null) {
    return ''
  }
  const payload = event as {
    detail?: { value?: unknown }
    target?: { value?: unknown }
  }
  const value = payload.detail?.value ?? payload.target?.value
  return typeof value === 'string' ? value : ''
}

function readEventSelection(
  event: unknown,
  options: { allowCursorOnly: boolean },
): TextSelectionRange | null {
  if (typeof event !== 'object' || event === null) {
    return null
  }
  const payload = event as {
    detail?: { cursor?: unknown; selectionStart?: unknown; selectionEnd?: unknown }
    target?: { cursor?: unknown; selectionStart?: unknown; selectionEnd?: unknown }
  }
  const detail = payload.detail ?? payload.target
  if (!detail) {
    return null
  }

  const start = detail.selectionStart
  const end = detail.selectionEnd
  if (typeof start === 'number' && Number.isFinite(start) && start >= 0) {
    const safeStart = Math.floor(start)
    const safeEnd =
      typeof end === 'number' && Number.isFinite(end) && end >= 0 ? Math.floor(end) : safeStart
    return {
      start: Math.min(safeStart, safeEnd),
      end: Math.max(safeStart, safeEnd),
    }
  }

  if (
    options.allowCursorOnly &&
    typeof detail.cursor === 'number' &&
    Number.isFinite(detail.cursor) &&
    detail.cursor >= 0
  ) {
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
        title: options.title,
        content: options.content,
        confirmText: options.confirmText,
        cancelText: options.cancelText,
        confirmColor: options.confirmColor,
        success: (res) => {
          resolve(Boolean(res.confirm))
        },
        fail: () => {
          resolve(false)
        },
      })
    } catch {
      resolve(false)
    }
  })
}

export function useNoteEditorPage() {
  const authStore = useAuthStore()
  const noteFilterStore = useNoteFilterStore()

  const mode = ref<NoteEditorMode>('create')
  const editNoteId = ref<number | null>(null)
  const initialCourseId = ref<number | null>(null)
  const invalidId = ref(false)
  const needsLogin = ref(false)
  const activeTab = ref<NoteEditorTab>('edit')

  const courses = ref<Course[]>([])
  const coursesLoading = ref(false)
  const coursesError = ref('')
  const courseWarning = ref('')

  const editNote = ref<NoteDetail | null>(null)
  const editLoading = ref(false)
  const editLoadError = ref('')
  const editForbiddenOrNotFound = ref('')

  const form = reactive<NoteEditorFormState>({
    courseId: 0,
    title: '',
    content: '',
  })

  const fieldErrors = reactive<NoteEditorFieldErrors>({
    courseId: '',
    title: '',
    content: '',
  })

  const initialEditForm = ref<NoteEditorFormState>({
    courseId: 0,
    title: '',
    content: '',
  })

  const submitError = ref('')
  const draftPreservedNotice = ref(false)
  const submitting = ref(false)
  const importing = ref(false)
  const importedFileName = ref('')

  const hasSavedDraft = ref(false)
  const hasUserSelectedCourse = ref(false)
  const draftBannerText = ref('')
  const lastCursor = ref<TextSelectionRange | null>(null)
  const textareaFocus = ref(false)
  const textareaSelectionStart = ref(-1)
  const textareaSelectionEnd = ref(-1)

  let disposed = false
  let editorInitialized = false
  let draftOwnerUserId: number | null = null
  let autoLoginRedirectAttempted = false
  let restoredDraftOnInit = false
  let draftDirty = false
  let suppressUnloadDraftFlush = false
  let draftDebounceTimer: ReturnType<typeof setTimeout> | undefined
  let coursesRequestSeq = 0
  let editDetailRequestSeq = 0
  let submitRequestSeq = 0
  let modalOpen = false

  const currentUserId = computed(() => authStore.loginUser?.userId ?? null)

  const currentUserDisplayName = computed(() => authStore.displayName || '已登录同学')

  const authorInitial = computed(() => getAvatarInitial(currentUserDisplayName.value))

  const currentEditorUrl = computed(() =>
    buildNoteEditorUrl({
      id: mode.value === 'edit' ? editNoteId.value : undefined,
      courseId: mode.value === 'create' ? initialCourseId.value : undefined,
    }),
  )

  const titleLength = computed(() => getNoteTitleLength(form.title))

  const isTitleOverLimit = computed(() => titleLength.value > NOTE_TITLE_MAX_LENGTH)

  const contentLength = computed(() => form.content.length)

  const courseLabels = computed(() =>
    courses.value.map((course) => `${course.name} · ${course.department}`),
  )

  const selectedCourseIndex = computed(() => {
    const matchedIndex = courses.value.findIndex((course) => course.id === form.courseId)
    return matchedIndex >= 0 ? matchedIndex : 0
  })

  const selectedCourse = computed(
    () => courses.value.find((course) => course.id === form.courseId) ?? null,
  )

  const selectedCourseLabel = computed(() => {
    if (selectedCourse.value) {
      return `${selectedCourse.value.name} · ${selectedCourse.value.department}`
    }
    if (mode.value === 'edit' && courses.value.length === 0 && editNote.value?.courseName?.trim()) {
      return editNote.value.courseName.trim()
    }
    return ''
  })

  const previewCourseLabel = computed(() => {
    if (selectedCourse.value) {
      return selectedCourse.value.name
    }
    if (mode.value === 'edit' && editNote.value?.courseName?.trim()) {
      return editNote.value.courseName.trim()
    }
    return '未选择课程'
  })

  const previewTitle = computed(() => form.title.trim() || '未命名笔记')

  const hasPersistableDraftContent = computed(
    () =>
      form.title.trim().length > 0 ||
      form.content.trim().length > 0 ||
      (hasUserSelectedCourse.value && form.courseId > 0),
  )

  const canShowClearDraftAction = computed(
    () =>
      mode.value === 'create' &&
      (hasSavedDraft.value || Boolean(draftBannerText.value) || hasPersistableDraftContent.value),
  )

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

  const isFormLocked = computed(() => submitting.value || importing.value || editLoading.value)

  function clearDraftDebounceTimer(): void {
    if (draftDebounceTimer !== undefined) {
      clearTimeout(draftDebounceTimer)
      draftDebounceTimer = undefined
    }
  }

  function flushDraftSave(options?: { allowUnauthorizedFlush?: boolean }): void {
    clearDraftDebounceTimer()
    if (
      mode.value !== 'create' ||
      !editorInitialized ||
      needsLogin.value ||
      (!authStore.isLoggedIn && !options?.allowUnauthorizedFlush) ||
      suppressUnloadDraftFlush
    ) {
      return
    }

    const ownerId = currentUserId.value ?? draftOwnerUserId
    if (!hasPersistableDraftContent.value) {
      if (hasSavedDraft.value) {
        clearNoteEditorDraft(ownerId)
      }
      hasSavedDraft.value = false
      draftBannerText.value = ''
      draftDirty = false
      return
    }

    const saved = saveNoteEditorDraft(ownerId, {
      title: form.title,
      content: form.content,
      courseId: form.courseId,
    })
    if (saved) {
      hasSavedDraft.value = true
      draftBannerText.value = formatNoteEditorDraftStatus(saved.savedAt, 'autosaved')
      draftDirty = false
    }
  }

  function scheduleDraftSave(): void {
    if (
      mode.value !== 'create' ||
      !editorInitialized ||
      needsLogin.value ||
      !authStore.isLoggedIn
    ) {
      return
    }
    draftDirty = true
    clearDraftDebounceTimer()
    draftDebounceTimer = setTimeout(() => {
      draftDebounceTimer = undefined
      if (!disposed) {
        flushDraftSave()
      }
    }, DRAFT_AUTOSAVE_DELAY_MS)
  }

  function navigateBackOrFallback(fallbackUrl?: string): void {
    const useNotesFallback = () => {
      if (fallbackUrl) {
        try {
          uni.redirectTo({
            url: fallbackUrl,
            fail: () => {
              switchToNotesTab()
            },
          })
          return
        } catch {
          // 回退笔记广场
        }
      }
      switchToNotesTab()
    }

    if (canNavigateBack.value) {
      try {
        uni.navigateBack({
          delta: 1,
          fail: useNotesFallback,
        })
      } catch {
        useNotesFallback()
      }
      return
    }

    useNotesFallback()
  }

  function redirectToLoginPage(): void {
    if (disposed) {
      return
    }
    const targetUrl = currentEditorUrl.value
    authStore.setPendingRedirect(targetUrl)
    try {
      uni.navigateTo({
        url: buildAuthPageUrl(LOGIN_PAGE_URL, targetUrl),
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
  }

  function applyCourseListResolution(): void {
    if (courses.value.length === 0) {
      return
    }

    if (mode.value === 'edit') {
      if (form.courseId > 0) {
        const exists = courses.value.some((course) => course.id === form.courseId)
        if (!exists) {
          form.courseId = 0
          courseWarning.value = '原笔记所属课程已变更，请重新选择课程'
        }
      }
      return
    }

    if (form.courseId > 0) {
      const exists = courses.value.some((course) => course.id === form.courseId)
      if (!exists) {
        form.courseId = 0
        courseWarning.value = '原草稿课程已变更，请重新选择课程'
      }
      return
    }

    if (
      !restoredDraftOnInit &&
      initialCourseId.value !== null &&
      courses.value.some((course) => course.id === initialCourseId.value)
    ) {
      form.courseId = initialCourseId.value
    }
  }

  async function loadCourses(): Promise<boolean> {
    if (disposed) {
      return false
    }

    const reqSeq = ++coursesRequestSeq
    coursesLoading.value = true
    coursesError.value = ''

    try {
      const list = await listCourse({ silentError: true })
      if (disposed || reqSeq !== coursesRequestSeq) {
        return false
      }
      courses.value = Array.isArray(list) ? list : []
      applyCourseListResolution()
      return true
    } catch (error) {
      if (disposed || reqSeq !== coursesRequestSeq) {
        return false
      }
      coursesError.value = sanitizeEditorErrorMessage(
        error instanceof Error ? error.message : '',
        '课程列表加载失败，点击重试',
      )
      return false
    } finally {
      if (!disposed && reqSeq === coursesRequestSeq) {
        coursesLoading.value = false
      }
    }
  }

  async function loadEditDetail(): Promise<boolean> {
    const targetId = editNoteId.value
    if (disposed || mode.value !== 'edit' || targetId === null) {
      return false
    }

    const reqSeq = ++editDetailRequestSeq
    editLoading.value = true
    editLoadError.value = ''
    editForbiddenOrNotFound.value = ''

    try {
      const detail = await getNoteEditDetail(targetId, { silentError: true })
      if (disposed || reqSeq !== editDetailRequestSeq) {
        return false
      }

      const currentUid = authStore.loginUser?.userId
      if (typeof currentUid !== 'number' || detail.userId !== currentUid) {
        editNote.value = null
        editForbiddenOrNotFound.value = '只能编辑自己发布的笔记'
        return false
      }

      editNote.value = detail
      form.courseId = detail.courseId
      form.title = detail.title
      form.content = detail.content
      initialEditForm.value = {
        courseId: detail.courseId,
        title: detail.title,
        content: detail.content,
      }
      lastCursor.value = {
        start: detail.content.length,
        end: detail.content.length,
      }
      applyCourseListResolution()
      return true
    } catch (error) {
      if (disposed || reqSeq !== editDetailRequestSeq) {
        return false
      }

      const rawMessage = error instanceof Error ? error.message : ''
      const isUnauthorized = !authStore.isLoggedIn || rawMessage === '登录已过期，请重新登录'
      if (isUnauthorized) {
        needsLogin.value = true
        editorInitialized = false
        return false
      }

      editNote.value = null
      if (rawMessage.includes('不存在')) {
        editForbiddenOrNotFound.value = '未找到该笔记，可能已被删除'
      } else if (
        rawMessage.includes('权限') ||
        rawMessage.includes('只能编辑') ||
        rawMessage === '没有权限访问该资源'
      ) {
        editForbiddenOrNotFound.value = '只能编辑自己发布的笔记'
      } else {
        editLoadError.value = sanitizeEditorErrorMessage(
          rawMessage,
          '笔记内容加载失败，请检查网络后重试',
        )
      }
      return false
    } finally {
      if (!disposed && reqSeq === editDetailRequestSeq) {
        editLoading.value = false
      }
    }
  }

  function resetEditorRuntimeState(): void {
    editorInitialized = false
    draftOwnerUserId = null
    restoredDraftOnInit = false
    draftDirty = false
    suppressUnloadDraftFlush = false
    clearDraftDebounceTimer()

    coursesRequestSeq += 1
    editDetailRequestSeq += 1
    submitRequestSeq += 1

    activeTab.value = 'edit'
    courses.value = []
    coursesLoading.value = false
    coursesError.value = ''
    courseWarning.value = ''

    editNote.value = null
    editLoading.value = false
    editLoadError.value = ''
    editForbiddenOrNotFound.value = ''

    form.courseId = 0
    form.title = ''
    form.content = ''
    fieldErrors.courseId = ''
    fieldErrors.title = ''
    fieldErrors.content = ''
    initialEditForm.value = { courseId: 0, title: '', content: '' }

    submitError.value = ''
    draftPreservedNotice.value = false
    submitting.value = false
    importing.value = false
    importedFileName.value = ''
    hasSavedDraft.value = false
    hasUserSelectedCourse.value = false
    draftBannerText.value = ''
    lastCursor.value = null
    textareaFocus.value = false
    textareaSelectionStart.value = -1
    textareaSelectionEnd.value = -1
  }

  function initializeAuthenticatedEditor(): void {
    if (disposed || editorInitialized || invalidId.value || !authStore.isLoggedIn) {
      return
    }
    editorInitialized = true
    draftOwnerUserId = currentUserId.value

    if (mode.value === 'create') {
      const restored = loadNoteEditorDraft(currentUserId.value)
      if (restored) {
        restoredDraftOnInit = true
        form.title = restored.title
        form.content = restored.content
        form.courseId = restored.courseId
        hasSavedDraft.value = true
        hasUserSelectedCourse.value = restored.courseId > 0
        draftBannerText.value = formatNoteEditorDraftStatus(restored.savedAt, 'restored')
        lastCursor.value =
          restored.content.length > 0
            ? { start: restored.content.length, end: restored.content.length }
            : null
      } else {
        restoredDraftOnInit = false
      }
      void loadCourses()
      return
    }

    void Promise.all([loadCourses(), loadEditDetail()])
  }

  function handleLoad(options?: Record<string, unknown>): void {
    disposed = false
    autoLoginRedirectAttempted = false
    resetEditorRuntimeState()

    const rawId = options?.id
    const hasIdParam = rawId !== undefined && rawId !== null && String(rawId).trim().length > 0

    if (hasIdParam) {
      mode.value = 'edit'
      initialCourseId.value = null
      try {
        uni.setNavigationBarTitle({ title: '编辑笔记' })
      } catch {
        // 测试或受限环境忽略导航栏标题设置
      }

      const parsedId = parsePositiveNoteId(rawId)
      if (parsedId === null) {
        editNoteId.value = null
        invalidId.value = true
        needsLogin.value = false
        return
      }

      editNoteId.value = parsedId
      invalidId.value = false
    } else {
      mode.value = 'create'
      editNoteId.value = null
      invalidId.value = false
      initialCourseId.value = parsePositiveNoteId(options?.courseId)
      try {
        uni.setNavigationBarTitle({ title: '发布笔记' })
      } catch {
        // 测试或受限环境忽略导航栏标题设置
      }
    }

    authStore.hydrate()
    if (!authStore.isLoggedIn) {
      needsLogin.value = true
      if (!autoLoginRedirectAttempted) {
        autoLoginRedirectAttempted = true
        redirectToLoginPage()
      }
      return
    }

    needsLogin.value = false
    initializeAuthenticatedEditor()
  }

  function handleShow(): void {
    if (disposed || invalidId.value) {
      return
    }

    authStore.hydrate()
    if (!authStore.isLoggedIn) {
      needsLogin.value = true
      return
    }

    needsLogin.value = false
    if (editorInitialized && currentUserId.value !== draftOwnerUserId) {
      resetEditorRuntimeState()
    }
    if (!editorInitialized) {
      initializeAuthenticatedEditor()
    }
  }

  function handleRequestLogin(): void {
    if (disposed) {
      return
    }
    redirectToLoginPage()
  }

  function handleRetryCourses(): void {
    if (disposed || coursesLoading.value) {
      return
    }
    void loadCourses()
  }

  function handleRetryEditLoad(): void {
    if (disposed || mode.value !== 'edit' || editLoading.value) {
      return
    }
    void Promise.all([
      courses.value.length === 0 ? loadCourses() : Promise.resolve(true),
      loadEditDetail(),
    ])
  }

  function handleGoBack(): void {
    navigateBackOrFallback()
  }

  function handleSwitchTab(nextTab: NoteEditorTab): void {
    if (disposed || submitting.value || importing.value || nextTab === activeTab.value) {
      return
    }
    if (nextTab === 'preview') {
      textareaFocus.value = false
      textareaSelectionStart.value = -1
      textareaSelectionEnd.value = -1
      try {
        uni.hideKeyboard()
      } catch {
        // 忽略受限宿主环境收起键盘异常
      }
    }
    activeTab.value = nextTab
  }

  function handleCoursePickerChange(event: unknown): void {
    if (isFormLocked.value || courses.value.length === 0) {
      return
    }
    const rawValue =
      typeof event === 'object' && event !== null
        ? (event as { detail?: { value?: unknown } }).detail?.value
        : event
    const index = Number(rawValue)
    if (!Number.isInteger(index) || index < 0 || index >= courses.value.length) {
      return
    }
    const picked = courses.value[index]
    if (!picked) {
      return
    }

    form.courseId = picked.id
    hasUserSelectedCourse.value = true
    fieldErrors.courseId = ''
    courseWarning.value = ''
    submitError.value = ''
    draftPreservedNotice.value = false
    scheduleDraftSave()
  }

  function handleTitleInput(event: unknown): void {
    if (isFormLocked.value) {
      return
    }
    form.title = readEventValue(event)
    fieldErrors.title = ''
    submitError.value = ''
    draftPreservedNotice.value = false
    scheduleDraftSave()
  }

  function handleTextareaInput(event: unknown): void {
    if (isFormLocked.value) {
      return
    }
    form.content = readEventValue(event)
    fieldErrors.content = ''
    submitError.value = ''
    draftPreservedNotice.value = false
    textareaSelectionStart.value = -1
    textareaSelectionEnd.value = -1
    const cursor = readEventSelection(event, { allowCursorOnly: true })
    if (cursor) {
      lastCursor.value = cursor
    }
    scheduleDraftSave()
  }

  function handleTextareaBlur(event: unknown): void {
    textareaFocus.value = false
    textareaSelectionStart.value = -1
    textareaSelectionEnd.value = -1
    const selection = readEventSelection(event, { allowCursorOnly: true })
    if (selection) {
      lastCursor.value = selection
    }
  }

  function handleToolbarAction(actionId: MarkdownToolbarActionId): void {
    if (disposed || isFormLocked.value || activeTab.value !== 'edit') {
      return
    }
    const result = applyMarkdownToolbarAction(form.content, actionId, lastCursor.value)
    form.content = result.content
    lastCursor.value = result.selection
    textareaSelectionStart.value = result.selection.start
    textareaSelectionEnd.value = result.selection.end
    textareaFocus.value = true
    fieldErrors.content = ''
    submitError.value = ''
    draftPreservedNotice.value = false
    scheduleDraftSave()
  }

  async function handleImportMarkdown(): Promise<boolean> {
    if (disposed || importing.value || submitting.value || editLoading.value || modalOpen) {
      return false
    }

    importing.value = true
    try {
      const picked = await pickMarkdownFile()
      if (disposed) {
        return false
      }

      if (picked.status === 'cancelled') {
        return false
      }

      if (picked.status === 'error') {
        uni.showToast({
          title: sanitizeEditorErrorMessage(picked.message, '导入文件失败，请稍后重试'),
          icon: 'none',
        })
        return false
      }

      if (form.content.trim().length > 0) {
        modalOpen = true
        const confirmed = await showConfirmModal({
          title: '覆盖确认',
          content: `当前编辑区已有正文内容，导入「${picked.fileName}」将替换现有正文，是否继续？`,
          confirmText: '确认覆盖',
          cancelText: '保留原文',
          confirmColor: '#c96442',
        })
        modalOpen = false
        if (!confirmed || disposed) {
          return false
        }
      }

      form.content = picked.content
      importedFileName.value = picked.fileName
      lastCursor.value = {
        start: picked.content.length,
        end: picked.content.length,
      }
      textareaSelectionStart.value = -1
      textareaSelectionEnd.value = -1
      fieldErrors.content = ''
      submitError.value = ''
      draftPreservedNotice.value = false

      let titleFilled = false
      if (!form.title.trim()) {
        const candidateTitle = getMarkdownTitleFromFileName(picked.fileName)
        if (candidateTitle) {
          form.title = candidateTitle
          fieldErrors.title = ''
          titleFilled = true
        }
      }

      if (mode.value === 'create') {
        flushDraftSave()
      }

      uni.showToast({
        title: titleFilled
          ? `已导入「${picked.fileName}」内容，并已填入标题`
          : `已导入「${picked.fileName}」内容`,
        icon: 'none',
      })
      return true
    } finally {
      modalOpen = false
      if (!disposed) {
        importing.value = false
      }
    }
  }

  async function handleClearDraft(): Promise<boolean> {
    if (disposed || mode.value !== 'create' || submitting.value || importing.value || modalOpen) {
      return false
    }

    modalOpen = true
    const confirmed = await showConfirmModal({
      title: '清空草稿',
      content: '确定要清空当前本地草稿吗？清空后将无法恢复。',
      confirmText: '确认清空',
      cancelText: '继续保留',
      confirmColor: '#b53333',
    })
    modalOpen = false

    if (!confirmed || disposed) {
      return false
    }

    clearDraftDebounceTimer()
    draftDirty = false
    clearNoteEditorDraft(currentUserId.value)
    form.courseId = 0
    form.title = ''
    form.content = ''
    fieldErrors.courseId = ''
    fieldErrors.title = ''
    fieldErrors.content = ''
    courseWarning.value = ''
    submitError.value = ''
    draftPreservedNotice.value = false
    importedFileName.value = ''
    hasSavedDraft.value = false
    hasUserSelectedCourse.value = false
    draftBannerText.value = ''
    lastCursor.value = null
    textareaFocus.value = false
    textareaSelectionStart.value = -1
    textareaSelectionEnd.value = -1

    uni.showToast({
      title: '已清空草稿',
      icon: 'none',
    })
    return true
  }

  async function handleCancelAndBack(): Promise<void> {
    if (disposed || submitting.value || importing.value || modalOpen) {
      return
    }

    if (mode.value === 'create') {
      if (draftDirty || hasSavedDraft.value || hasPersistableDraftContent.value) {
        flushDraftSave()
      }
      navigateBackOrFallback()
      return
    }

    if (editNote.value && isNoteEditorContentDirty(form, initialEditForm.value)) {
      modalOpen = true
      const confirmed = await showConfirmModal({
        title: '放弃修改',
        content: '当前有未保存的修改，确认放弃并返回吗？',
        confirmText: '放弃修改',
        cancelText: '继续编辑',
        confirmColor: '#b53333',
      })
      modalOpen = false
      if (!confirmed || disposed) {
        return
      }
    }

    const fallbackDetailUrl =
      editNoteId.value !== null ? `${NOTE_DETAIL_PAGE_URL}?id=${editNoteId.value}` : undefined
    navigateBackOrFallback(fallbackDetailUrl)
  }

  async function handleSubmit(): Promise<boolean> {
    if (
      disposed ||
      submitting.value ||
      importing.value ||
      needsLogin.value ||
      invalidId.value ||
      editLoading.value ||
      modalOpen
    ) {
      return false
    }

    if (
      mode.value === 'edit' &&
      (!editNote.value || editLoadError.value || editForbiddenOrNotFound.value)
    ) {
      return false
    }

    const validation = validateNoteEditorForm(form)
    if (!validation.valid) {
      fieldErrors.courseId = validation.errors.courseId
      fieldErrors.title = validation.errors.title
      fieldErrors.content = validation.errors.content
      if (activeTab.value === 'preview') {
        activeTab.value = 'edit'
      }
      uni.showToast({
        title: validation.firstError,
        icon: 'none',
      })
      return false
    }

    submitting.value = true
    submitError.value = ''
    draftPreservedNotice.value = false
    const reqSeq = ++submitRequestSeq

    try {
      if (mode.value === 'create') {
        flushDraftSave()
        const created = await createNote(
          {
            title: validation.trimmedTitle,
            content: form.content,
            courseId: form.courseId,
          },
          { silentError: true },
        )

        if (disposed || reqSeq !== submitRequestSeq) {
          return false
        }

        suppressUnloadDraftFlush = true
        clearDraftDebounceTimer()
        draftDirty = false
        clearNoteEditorDraft(currentUserId.value)
        hasSavedDraft.value = false
        draftBannerText.value = ''
        noteFilterStore.markNotesDirty()

        uni.showToast({
          title: '笔记已发布',
          icon: 'none',
        })

        if (!isValidPositiveId(created?.id)) {
          switchToNotesTab()
          return true
        }

        const detailUrl = `${NOTE_DETAIL_PAGE_URL}?id=${created.id}`
        try {
          uni.redirectTo({
            url: detailUrl,
            fail: () => {
              switchToNotesTab()
            },
          })
        } catch {
          switchToNotesTab()
        }
        return true
      }

      const targetId = editNoteId.value
      if (targetId === null) {
        return false
      }

      await updateNote(
        targetId,
        {
          title: validation.trimmedTitle,
          content: form.content,
          courseId: form.courseId,
        },
        { silentError: true },
      )

      if (disposed || reqSeq !== submitRequestSeq) {
        return false
      }

      noteFilterStore.markNotesDirty()
      markNoteDetailDirty(targetId)

      uni.showToast({
        title: '修改已保存',
        icon: 'none',
      })

      navigateBackOrFallback(`${NOTE_DETAIL_PAGE_URL}?id=${targetId}`)
      return true
    } catch (error) {
      if (disposed || reqSeq !== submitRequestSeq) {
        return false
      }

      const rawMessage = error instanceof Error ? error.message : ''
      const isUnauthorized = !authStore.isLoggedIn || rawMessage === '登录已过期，请重新登录'

      if (isUnauthorized) {
        if (mode.value === 'create') {
          flushDraftSave({ allowUnauthorizedFlush: true })
        }
        return false
      }

      const isForbiddenStatus = rawMessage === '没有权限访问该资源'
      const safeMessage = sanitizeEditorErrorMessage(
        rawMessage,
        mode.value === 'create' ? '发布笔记失败，请稍后重试' : '保存修改失败，请稍后重试',
      )
      submitError.value = safeMessage
      draftPreservedNotice.value = true
      if (activeTab.value === 'preview') {
        activeTab.value = 'edit'
      }
      if (!isForbiddenStatus) {
        uni.showToast({
          title: safeMessage,
          icon: 'none',
        })
      }
      return false
    } finally {
      if (!disposed && reqSeq === submitRequestSeq) {
        submitting.value = false
      }
    }
  }

  function handleHide(): void {
    if (disposed || suppressUnloadDraftFlush) {
      return
    }
    if (
      mode.value === 'create' &&
      (draftDirty || hasSavedDraft.value || hasPersistableDraftContent.value)
    ) {
      flushDraftSave()
    }
  }

  function handleUnload(): void {
    if (disposed) {
      return
    }
    if (
      mode.value === 'create' &&
      !suppressUnloadDraftFlush &&
      (draftDirty || hasSavedDraft.value || hasPersistableDraftContent.value)
    ) {
      flushDraftSave()
    }
    disposed = true
    clearDraftDebounceTimer()
    coursesRequestSeq += 1
    editDetailRequestSeq += 1
    submitRequestSeq += 1
    submitting.value = false
    importing.value = false
    modalOpen = false
  }

  if (getCurrentScope()) {
    onScopeDispose(handleUnload)
  }

  return {
    mode,
    editNoteId,
    invalidId,
    needsLogin,
    activeTab,
    courses,
    coursesLoading,
    coursesError,
    courseWarning,
    editNote,
    editLoading,
    editLoadError,
    editForbiddenOrNotFound,
    form,
    fieldErrors,
    submitError,
    draftPreservedNotice,
    submitting,
    importing,
    importedFileName,
    hasSavedDraft,
    draftBannerText,
    lastCursor,
    textareaFocus,
    textareaSelectionStart,
    textareaSelectionEnd,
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
    handleLoad,
    handleShow,
    handleHide,
    handleUnload,
    handleRequestLogin,
    handleRetryCourses,
    handleRetryEditLoad,
    handleGoBack,
    handleSwitchTab,
    handleCoursePickerChange,
    handleTitleInput,
    handleTextareaInput,
    handleTextareaBlur,
    handleToolbarAction,
    handleImportMarkdown,
    handleClearDraft,
    handleCancelAndBack,
    handleSubmit,
  }
}
