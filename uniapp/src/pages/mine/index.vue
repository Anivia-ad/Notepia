<template>
  <view
    class="flex min-h-screen flex-col gap-4 bg-canvas px-4 pb-[calc(32rpx+env(safe-area-inset-bottom))] pt-4 text-ink"
  >
    <view class="flex flex-col gap-1">
      <AppTag variant="sand" size="sm" custom-class="self-start">Notepia · 我的</AppTag>
      <text class="text-[40rpx] font-medium leading-[1.25] text-ink">个人学习空间</text>
    </view>

    <template v-if="!authStore.isLoggedIn">
      <GuestWelcomeCard @login="goToLogin" @register="goToRegister" />

      <AppCard padding="none">
        <view
          class="flex min-h-[88rpx] flex-row items-center justify-between gap-3 px-4 py-3 active:opacity-80"
          @tap="goToCoursesTab"
        >
          <view class="flex min-w-0 flex-1 flex-col gap-0.5">
            <text class="text-sm font-medium text-ink">探索课程广场</text>
            <text class="text-xs text-subtle">匿名按学科浏览同学们分享的 Markdown 笔记</text>
          </view>
          <image src="/static/icons/chevron-right.png" mode="aspectFit" class="h-4 w-4 shrink-0" />
        </view>
      </AppCard>
    </template>

    <template v-else>
      <StudentProfileCard
        :display-name="studentDisplayName"
        :avatar-initial="avatarInitial"
        :avatar-url="studentAvatarUrl"
        :username="studentUsername"
        :email="studentEmail"
        :bio="studentBio"
        :loading="profileLoading && !profile"
        :error="profileError"
        @retry="retryProfile"
      />

      <LearningOverviewGrid
        :total-notes="totalNotesCount"
        :total-views="totalViewsCount"
        :loading="statsLoading"
        :error="statsError"
        @view-stats="goToStats"
        @retry="retryStats"
      />

      <UserQuickEntryList
        @profile-edit="goToProfileEdit"
        @security="goToSecurity"
        @stats="goToStats"
      />

      <view class="flex flex-col gap-3">
        <view class="flex flex-row items-center justify-between gap-3 px-1">
          <view class="flex flex-row items-center gap-2">
            <text class="text-[34rpx] font-medium leading-[1.3] text-ink">我的笔记</text>
            <text v-if="notesInitialized" class="text-xs tabular-nums text-subtle">
              共 {{ cachedTotalNotes }} 篇
            </text>
          </view>
          <view
            class="inline-flex min-h-[88rpx] shrink-0 items-center px-2 text-xs font-medium text-brand active:opacity-80"
            @tap="goToCreateNote"
          >
            <text>发布新笔记</text>
          </view>
        </view>

        <MyNotesCoursePicker
          v-if="showCoursePicker"
          :options="coursePickerOptions"
          :selected-course-id="selectedCourseId"
          :disabled="notesLoading || deletingNoteId !== null"
          @change="selectCourse"
        />

        <view v-if="notesLoading && myNotes.length === 0" class="flex flex-col gap-3">
          <view
            v-for="item in SKELETON_COUNT"
            :key="item"
            class="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4"
          >
            <view class="h-5 w-4/5 rounded-md bg-surface-sand" />
            <view class="flex flex-row items-center justify-between gap-2">
              <view class="h-6 w-20 rounded-full bg-surface-sand" />
              <view class="h-4 w-28 rounded-md bg-surface-sand" />
            </view>
            <view class="h-[1px] bg-line" />
            <view class="flex flex-row justify-end gap-3">
              <view class="h-[88rpx] w-16 rounded-lg bg-surface-sand" />
              <view class="h-[88rpx] w-16 rounded-lg bg-surface-sand" />
            </view>
          </view>
        </view>

        <AppEmptyState
          v-else-if="notesError && myNotes.length === 0"
          title="笔记加载失败"
          :description="notesError"
          action-text="重新加载"
          @action="retryNotes"
        />

        <AppEmptyState
          v-else-if="
            notesInitialized && !notesLoading && myNotes.length === 0 && selectedCourseId !== null
          "
          title="该课程下已无笔记"
          description="你可以切换其他课程筛选，或查看全部已发布的笔记。"
          action-text="查看全部课程"
          @action="selectCourse(null)"
        />

        <AppEmptyState
          v-else-if="notesInitialized && !notesLoading && myNotes.length === 0"
          title="还没有发布过笔记"
          description="将课堂整理好的 Markdown 笔记分享给同学，也可以从微信聊天记录一键导入。"
          action-text="去写第一篇笔记"
          @action="goToCreateNote"
        />

        <view v-else class="flex flex-col gap-3">
          <view
            v-if="notesError && myNotes.length > 0"
            class="flex flex-row items-center justify-between gap-2 rounded-xl border border-line-warm bg-canvas px-3 py-1"
          >
            <text class="min-w-0 flex-1 text-xs text-muted">{{ notesError }}</text>
            <view
              class="inline-flex min-h-[88rpx] shrink-0 items-center px-2 text-xs font-medium text-brand active:opacity-80"
              @tap="retryNotes"
            >
              <text>重新加载</text>
            </view>
          </view>

          <MyNoteManageCard
            v-for="note in myNotes"
            :key="note.id"
            :note="note"
            :deleting="deletingNoteId === note.id"
            @open="openNoteDetail"
            @edit="goToEditNote"
            @delete="handleDeleteNote"
          />
        </view>
      </view>

      <AppButton variant="secondary" size="lg" :block="true" @click="handleLogout">
        退出登录
      </AppButton>
    </template>
  </view>
</template>

<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppTag from '@/components/AppTag.vue'
import GuestWelcomeCard from '@/components/GuestWelcomeCard.vue'
import LearningOverviewGrid from '@/components/LearningOverviewGrid.vue'
import MyNoteManageCard from '@/components/MyNoteManageCard.vue'
import MyNotesCoursePicker from '@/components/MyNotesCoursePicker.vue'
import StudentProfileCard from '@/components/StudentProfileCard.vue'
import UserQuickEntryList from '@/components/UserQuickEntryList.vue'
import { useMinePage } from '@/composables/useMinePage'

const SKELETON_COUNT = 2

const {
  authStore,
  profile,
  profileLoading,
  profileError,
  statsLoading,
  statsError,
  myNotes,
  notesLoading,
  notesError,
  notesInitialized,
  selectedCourseId,
  cachedTotalNotes,
  coursePickerOptions,
  showCoursePicker,
  deletingNoteId,
  studentUsername,
  studentEmail,
  studentBio,
  studentDisplayName,
  avatarInitial,
  studentAvatarUrl,
  totalNotesCount,
  totalViewsCount,
  handleShow,
  retryProfile,
  retryStats,
  retryNotes,
  selectCourse,
  goToLogin,
  goToRegister,
  goToProfileEdit,
  goToSecurity,
  goToStats,
  goToCreateNote,
  openNoteDetail,
  goToEditNote,
  goToCoursesTab,
  handleDeleteNote,
  handleLogout,
} = useMinePage()

onShow(() => {
  handleShow()
})
</script>
