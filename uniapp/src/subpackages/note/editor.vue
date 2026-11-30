<template>
  <view
    class="flex min-h-screen flex-col gap-3 bg-canvas px-4 pb-[calc(32rpx+env(safe-area-inset-bottom))] pt-3 text-ink"
  >
    <AppEmptyState
      v-if="invalidId"
      title="未找到该笔记"
      description="笔记链接无效或已被删除，返回继续浏览。"
      :action-text="canNavigateBack ? '返回上一页' : '返回笔记广场'"
      @action="handleGoBack"
    />

    <view v-else-if="needsLogin" class="flex flex-col gap-3">
      <AppEmptyState
        title="请先登录后再创作"
        description="登录后可发布课程笔记、从微信聊天导入 Markdown 或修改本人笔记。"
        action-text="去登录"
        @action="handleRequestLogin"
      />
      <view class="flex items-center justify-center">
        <view
          class="inline-flex min-h-[88rpx] items-center justify-center px-4 text-sm text-muted active:opacity-80"
          @tap="handleGoBack"
        >
          <text>返回</text>
        </view>
      </view>
    </view>

    <template v-else-if="mode === 'edit' && editLoading && !editNote">
      <AppCard padding="md">
        <view class="flex flex-col gap-3.5">
          <view class="h-[88rpx] w-full rounded-xl bg-surface-sand" />
          <view class="h-[88rpx] w-full rounded-xl bg-surface-sand" />
          <view class="h-[88rpx] w-full rounded-xl bg-surface-sand" />
          <view class="h-[520rpx] w-full rounded-xl bg-surface-sand" />
        </view>
      </AppCard>
    </template>

    <AppEmptyState
      v-else-if="mode === 'edit' && editForbiddenOrNotFound"
      :title="editForbiddenOrNotFound"
      description="仅作者本人可以编辑自己的笔记，返回上一页继续浏览。"
      :action-text="canNavigateBack ? '返回上一页' : '返回笔记广场'"
      @action="handleGoBack"
    />

    <AppEmptyState
      v-else-if="mode === 'edit' && editLoadError && !editNote"
      title="笔记内容加载失败"
      :description="editLoadError"
      action-text="重新加载"
      @action="handleRetryEditLoad"
    />

    <template v-else>
      <view class="sticky top-0 z-20 flex flex-col gap-2 bg-canvas pb-2">
        <view class="flex flex-row gap-1 rounded-xl border border-line-warm bg-surface-sand p-1">
          <view
            :aria-disabled="submitting || importing"
            :class="tabItemClass(activeTab === 'edit')"
            @tap="handleSwitchTab('edit')"
          >
            <text>编辑</text>
          </view>
          <view
            :aria-disabled="submitting || importing"
            :class="tabItemClass(activeTab === 'preview')"
            @tap="handleSwitchTab('preview')"
          >
            <text>预览</text>
          </view>
        </view>

        <MarkdownToolbar
          v-if="activeTab === 'edit'"
          :disabled="submitting || importing"
          @action="handleToolbarAction"
        />
      </view>

      <view v-if="activeTab === 'edit'" class="flex flex-col gap-3">
        <view
          v-if="mode === 'create' && canShowClearDraftAction"
          class="flex flex-row items-center justify-between gap-3 rounded-xl border border-line-warm bg-surface-sand px-3.5 py-1.5"
        >
          <text class="min-w-0 flex-1 text-xs leading-relaxed text-ink-charcoal">
            {{ draftBannerText || '草稿将自动暂存在本机' }}
          </text>
          <view
            :aria-disabled="submitting || importing"
            class="inline-flex min-h-[88rpx] shrink-0 items-center px-2 text-xs font-medium text-danger active:opacity-80"
            @tap="handleClearDraft"
          >
            <text>清空草稿</text>
          </view>
        </view>

        <AppCard padding="md">
          <view class="flex flex-col gap-3.5">
            <view class="flex flex-col gap-1.5">
              <text class="text-sm font-medium text-ink">所属课程 *</text>

              <view
                v-if="coursesLoading && courses.length === 0"
                class="flex min-h-[88rpx] items-center rounded-xl border border-line-warm bg-surface-pure px-3.5"
              >
                <text class="text-sm text-subtle">正在加载课程列表...</text>
              </view>

              <view
                v-else-if="coursesError && courses.length === 0"
                class="flex min-h-[88rpx] flex-row items-center justify-between gap-2 rounded-xl border border-line-warm bg-surface-pure px-3.5"
              >
                <text class="min-w-0 flex-1 text-sm text-muted">{{ coursesError }}</text>
                <view
                  class="inline-flex min-h-[88rpx] shrink-0 items-center px-2 text-sm font-medium text-brand active:opacity-80"
                  @tap="handleRetryCourses"
                >
                  <text>重新加载课程</text>
                </view>
              </view>

              <picker
                v-else
                mode="selector"
                :range="courseLabels"
                :value="selectedCourseIndex"
                :disabled="isFormLocked || courses.length === 0"
                @change="handleCoursePickerChange"
              >
                <view :class="coursePickerBoxClass">
                  <text :class="coursePickerTextClass">
                    {{
                      selectedCourseLabel ||
                      (courses.length > 0 ? '请选择所属课程' : '暂无可选课程')
                    }}
                  </text>
                  <image
                    src="/static/icons/chevron-right.png"
                    mode="aspectFit"
                    class="h-4 w-4 shrink-0"
                  />
                </view>
              </picker>

              <text v-if="fieldErrors.courseId" class="text-xs leading-normal text-danger">
                {{ fieldErrors.courseId }}
              </text>
              <text v-else-if="courseWarning" class="text-xs leading-normal text-brand">
                {{ courseWarning }}
              </text>
            </view>

            <view class="flex flex-col gap-1.5">
              <view class="flex flex-row items-center justify-between gap-2">
                <text class="text-sm font-medium text-ink">笔记标题 *</text>
                <text :class="titleCounterClass">
                  {{ titleLength }}/{{ NOTE_TITLE_MAX_LENGTH }}
                </text>
              </view>

              <view :class="titleInputBoxClass">
                <input
                  :value="form.title"
                  :disabled="isFormLocked"
                  :maxlength="-1"
                  confirm-type="next"
                  placeholder="例如：操作系统进程调度核心要点"
                  placeholder-class="text-subtle"
                  class="h-[88rpx] min-h-[88rpx] w-full text-sm text-ink"
                  @input="handleTitleInput"
                  @focus="titleFocused = true"
                  @blur="titleFocused = false"
                />
              </view>

              <text v-if="fieldErrors.title" class="text-xs leading-normal text-danger">
                {{ fieldErrors.title }}
              </text>
              <text v-else-if="isTitleOverLimit" class="text-xs leading-normal text-danger">
                标题长度不能超过 {{ NOTE_TITLE_MAX_LENGTH }} 个字符
              </text>
            </view>

            <view
              class="flex flex-row items-center justify-between gap-3 rounded-xl border border-line-warm bg-canvas p-3"
            >
              <view class="flex min-w-0 flex-1 flex-col gap-1">
                <text class="text-sm font-medium text-ink">从微信聊天导入 Markdown</text>
                <text class="text-xs leading-relaxed text-muted">
                  支持 .md / .markdown（2MB 以内），内容直接填入正文
                </text>
              </view>
              <AppButton
                variant="secondary"
                size="sm"
                custom-class="shrink-0"
                :disabled="importing || submitting || editLoading"
                @click="handleImportMarkdown"
              >
                {{ importing ? '读取中...' : '选择文件' }}
              </AppButton>
            </view>
          </view>
        </AppCard>

        <AppCard padding="md">
          <view class="flex flex-col gap-2.5">
            <view class="flex flex-row flex-wrap items-center justify-between gap-2">
              <text class="text-sm font-medium text-ink">Markdown 正文 *</text>
              <view class="flex flex-row items-center gap-2">
                <text
                  v-if="importedFileName"
                  class="max-w-[320rpx] truncate rounded-md bg-surface-sand px-2 py-0.5 text-xs text-ink-charcoal"
                >
                  已导入：{{ importedFileName }}
                </text>
                <text class="text-xs text-subtle">{{ contentLength }} 字</text>
              </view>
            </view>

            <view :class="contentInputBoxClass">
              <textarea
                :value="form.content"
                :disabled="isFormLocked"
                :focus="textareaFocus"
                :selection-start="textareaSelectionStart"
                :selection-end="textareaSelectionEnd"
                :maxlength="-1"
                :adjust-position="true"
                :cursor-spacing="24"
                :show-confirm-bar="false"
                placeholder="# 开始整理课堂笔记，支持标准 Markdown 语法..."
                placeholder-class="text-subtle"
                class="h-[520rpx] w-full text-sm leading-relaxed text-ink"
                @input="handleTextareaInput"
                @focus="contentFocused = true"
                @blur="onTextareaBlur"
              />
            </view>

            <view
              v-if="fieldErrors.content || submitError || draftPreservedNotice"
              class="flex flex-col gap-1"
            >
              <text v-if="fieldErrors.content" class="text-xs leading-normal text-danger">
                {{ fieldErrors.content }}
              </text>
              <text v-else-if="submitError" class="text-xs leading-normal text-danger">
                {{ submitError }}
              </text>
              <text v-if="draftPreservedNotice" class="text-xs leading-normal text-muted">
                已为你保留当前编辑内容，修改后可重新提交。
              </text>
            </view>
          </view>
        </AppCard>

        <view class="flex flex-col gap-2.5 pt-1">
          <AppButton
            variant="primary"
            size="lg"
            block
            :loading="submitting"
            :disabled="importing"
            @click="handleSubmit"
          >
            {{ mode === 'create' ? '发布笔记' : '保存修改' }}
          </AppButton>

          <view
            v-if="mode === 'create'"
            class="flex flex-row items-center justify-between gap-3 pt-1"
          >
            <AppButton
              variant="secondary"
              size="md"
              :disabled="submitting || importing"
              @click="handleCancelAndBack"
            >
              取消并返回
            </AppButton>
            <AppButton
              v-if="canShowClearDraftAction"
              variant="surface"
              size="md"
              :disabled="submitting || importing"
              @click="handleClearDraft"
            >
              <text class="text-danger">清空草稿</text>
            </AppButton>
          </view>

          <AppButton
            v-else
            variant="surface"
            size="md"
            block
            :disabled="submitting || importing"
            @click="handleCancelAndBack"
          >
            放弃修改并返回
          </AppButton>
        </view>
      </view>

      <view v-else class="flex flex-col gap-3">
        <view class="flex flex-row items-center justify-between gap-2 px-1">
          <text class="text-xs text-muted">实时预览（与笔记详情页排版一致）</text>
          <view
            class="inline-flex min-h-[88rpx] shrink-0 items-center px-2 text-xs font-medium text-brand active:opacity-80"
            @tap="handleSwitchTab('edit')"
          >
            <text>继续编辑</text>
          </view>
        </view>

        <AppCard padding="md">
          <view class="flex flex-col gap-4">
            <view class="flex flex-col gap-3">
              <AppTag variant="sand" size="sm" custom-class="self-start">
                {{ previewCourseLabel }}
              </AppTag>

              <text selectable class="break-words text-[40rpx] font-medium leading-[1.3] text-ink">
                {{ previewTitle }}
              </text>

              <view
                class="flex flex-row flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-subtle"
              >
                <view class="flex flex-row items-center gap-1.5">
                  <view
                    class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-sand"
                  >
                    <text class="text-[20rpx] font-medium text-ink-charcoal">
                      {{ authorInitial }}
                    </text>
                  </view>
                  <text class="text-ink-charcoal">{{ currentUserDisplayName }}</text>
                </view>
                <text>· 预览草稿</text>
              </view>
            </view>

            <view class="border-t border-line pt-4">
              <view
                v-if="!form.content.trim()"
                class="flex flex-col items-center justify-center gap-3 py-6 text-center"
              >
                <text class="text-sm leading-relaxed text-muted">
                  暂无可预览的正文内容，先写几段 Markdown 或从微信聊天导入文件。
                </text>
                <AppButton variant="secondary" size="sm" @click="handleSwitchTab('edit')">
                  返回编辑
                </AppButton>
              </view>
              <MarkdownRenderer
                v-else
                :content="form.content"
                variant="preview"
                :selectable="true"
              />
            </view>
          </view>
        </AppCard>

        <view class="flex flex-col gap-2.5 pt-1">
          <AppButton
            variant="primary"
            size="lg"
            block
            :loading="submitting"
            :disabled="importing"
            @click="handleSubmit"
          >
            {{ mode === 'create' ? '发布笔记' : '保存修改' }}
          </AppButton>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onHide, onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppTag from '@/components/AppTag.vue'
import MarkdownRenderer from './components/MarkdownRenderer.vue'
import MarkdownToolbar from './components/MarkdownToolbar.vue'
import { useNoteEditorPage } from './composables/useNoteEditorPage'
import { NOTE_TITLE_MAX_LENGTH } from './utils/noteEditorValidation'

const titleFocused = ref(false)
const contentFocused = ref(false)

const {
  mode,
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
  draftBannerText,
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
} = useNoteEditorPage()

const coursePickerBoxClass = computed(() => {
  const base =
    'flex min-h-[88rpx] flex-row items-center justify-between gap-2 rounded-xl border bg-surface-pure px-3.5'
  const borderClass = fieldErrors.courseId ? 'border-danger' : 'border-line-warm'
  return isFormLocked.value ? `${base} ${borderClass} opacity-60` : `${base} ${borderClass}`
})

const coursePickerTextClass = computed(
  () => `min-w-0 flex-1 truncate text-sm ${selectedCourseLabel.value ? 'text-ink' : 'text-subtle'}`,
)

const titleCounterClass = computed(
  () => `text-xs ${isTitleOverLimit.value ? 'font-medium text-danger' : 'text-subtle'}`,
)

const titleInputBoxClass = computed(() => {
  const base = 'rounded-xl border bg-surface-pure px-3.5 transition-colors'
  const borderClass =
    fieldErrors.title || isTitleOverLimit.value
      ? 'border-danger'
      : titleFocused.value
        ? 'border-focus'
        : 'border-line-warm'
  return isFormLocked.value ? `${base} ${borderClass} opacity-60` : `${base} ${borderClass}`
})

const contentInputBoxClass = computed(() => {
  const base = 'rounded-xl border bg-surface-pure px-3.5 py-2.5 transition-colors'
  const borderClass =
    fieldErrors.content || submitError.value
      ? 'border-danger'
      : contentFocused.value
        ? 'border-focus'
        : 'border-line-warm'
  return isFormLocked.value ? `${base} ${borderClass} opacity-60` : `${base} ${borderClass}`
})

function tabItemClass(active: boolean): string {
  const base =
    'flex flex-1 min-h-[88rpx] items-center justify-center rounded-lg text-sm transition-opacity'
  const state = active
    ? 'bg-surface text-ink font-medium border border-line-warm'
    : 'text-ink-charcoal'
  const disabledClass = submitting.value || importing.value ? 'opacity-50' : 'active:opacity-80'
  return `${base} ${state} ${disabledClass}`
}

function onTextareaBlur(event: unknown): void {
  contentFocused.value = false
  handleTextareaBlur(event)
}

onLoad((options) => {
  handleLoad(options)
})

onShow(() => {
  handleShow()
})

onHide(() => {
  handleHide()
})

onUnload(() => {
  handleUnload()
})
</script>
