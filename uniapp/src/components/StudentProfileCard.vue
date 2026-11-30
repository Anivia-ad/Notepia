<template>
  <AppCard padding="lg" :elevated="true">
    <view class="flex flex-col gap-4">
      <view class="flex flex-row items-center justify-between gap-3">
        <view class="flex min-w-0 flex-1 flex-row items-center gap-3">
          <view
            class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-sand text-lg font-medium text-ink-charcoal"
          >
            <image
              v-if="showAvatarImage"
              :src="avatarUrl"
              mode="aspectFill"
              class="h-full w-full"
              @error="avatarLoadFailed = true"
            />
            <text v-else>{{ avatarInitial }}</text>
          </view>
          <view class="flex min-w-0 flex-1 flex-col gap-0.5">
            <text class="truncate text-lg font-medium text-ink">{{ displayName }}</text>
            <text v-if="username" class="truncate text-xs text-subtle">@{{ username }}</text>
          </view>
        </view>
        <AppTag variant="brand" size="sm" custom-class="shrink-0">已登录</AppTag>
      </view>

      <view
        v-if="email"
        class="flex flex-row items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-3.5 py-2.5"
      >
        <text class="shrink-0 text-xs text-muted">绑定邮箱</text>
        <text class="min-w-0 truncate text-xs font-medium text-ink">{{ email }}</text>
      </view>

      <view v-if="loading && !hasBio" class="h-10 w-full rounded-lg bg-surface-sand" />
      <view v-else class="line-clamp-3 text-sm leading-relaxed text-muted">
        <text>{{ resolvedBio }}</text>
      </view>

      <view
        v-if="error"
        class="flex flex-row items-center justify-between gap-2 rounded-xl border border-line-warm bg-canvas px-3 py-1"
      >
        <text class="min-w-0 flex-1 text-xs text-muted">{{ error }}</text>
        <view
          class="inline-flex min-h-[88rpx] shrink-0 items-center px-2 text-xs font-medium text-brand active:opacity-80"
          @tap="emit('retry')"
        >
          <text>重新同步</text>
        </view>
      </view>
    </view>
  </AppCard>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppCard from '@/components/AppCard.vue'
import AppTag from '@/components/AppTag.vue'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

interface Props {
  displayName: string
  avatarInitial: string
  avatarUrl?: string
  username?: string
  email?: string
  bio?: string | null
  loading?: boolean
  error?: string
}

const props = withDefaults(defineProps<Props>(), {
  avatarUrl: '',
  username: '',
  email: '',
  bio: null,
  loading: false,
  error: '',
})

const emit = defineEmits<{
  retry: []
}>()

const avatarLoadFailed = ref(false)

watch(
  () => props.avatarUrl,
  () => {
    avatarLoadFailed.value = false
  },
)

const showAvatarImage = computed(() => Boolean(props.avatarUrl) && !avatarLoadFailed.value)
const hasBio = computed(() => typeof props.bio === 'string' && props.bio.trim().length > 0)
const resolvedBio = computed(() =>
  hasBio.value ? (props.bio as string).trim() : '暂未填写个人简介，点击资料编辑补充',
)
</script>
