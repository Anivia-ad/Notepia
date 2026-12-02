<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import SearchResultsPanel from '@/components/SearchResultsPanel.tsx'
import { useNoteSearch } from '@/composables/useNoteSearch'

const route = useRoute()
const router = useRouter()
const searchFocused = ref(false)
const activeResultIndex = ref(0)
const searchInputRef = ref<{ focus?: () => void } | null>(null)
let searchBlurTimer: ReturnType<typeof window.setTimeout> | undefined
let searchPointerInside = false
const {
  keyword: searchKeyword,
  loading: searchLoading,
  error: searchError,
  results: searchResults,
  total: searchTotal,
  page: searchPage,
  pageSize: searchPageSize,
  scheduleSearch,
  reset: resetSearchResults,
} = useNoteSearch()

const showSearchPanel = computed(() => {
  return searchFocused.value && Boolean(searchKeyword.value.trim())
})

watch(
  () => route.fullPath,
  () => {
    cancelSearchBlurTimer()
    searchFocused.value = false
  },
)

watch(searchResults, () => {
  activeResultIndex.value = 0
})

onUnmounted(() => {
  cancelSearchBlurTimer()
})

function cancelSearchBlurTimer() {
  if (searchBlurTimer !== undefined) {
    window.clearTimeout(searchBlurTimer)
    searchBlurTimer = undefined
  }
}

function closeSearchPanel() {
  cancelSearchBlurTimer()
  searchFocused.value = false
}

function scheduleSearchBlur() {
  cancelSearchBlurTimer()
  searchBlurTimer = window.setTimeout(() => {
    if (!searchPointerInside) {
      searchFocused.value = false
    }
    searchBlurTimer = undefined
  }, 160)
}

function handleSearchFocusIn() {
  cancelSearchBlurTimer()
  searchFocused.value = true
}

function handleSearchPointerDown() {
  cancelSearchBlurTimer()
  searchFocused.value = true
}

function handleSearchFocusOut(event: FocusEvent) {
  const nextTarget = event.relatedTarget

  if (event.currentTarget instanceof HTMLElement && nextTarget instanceof Node) {
    if (event.currentTarget.contains(nextTarget)) {
      return
    }
  }

  scheduleSearchBlur()
}

function handleSearchPointerEnter() {
  searchPointerInside = true
  cancelSearchBlurTimer()
}

function handleSearchPointerLeave() {
  searchPointerInside = false

  if (!hasSearchFocus()) {
    scheduleSearchBlur()
  }
}

function hasSearchFocus() {
  return (
    document.activeElement instanceof HTMLElement &&
    Boolean(document.activeElement.closest('.global-search'))
  )
}

async function handleSearchSubmit() {
  if (searchLoading.value) {
    return
  }

  const targetResult = searchResults.value[activeResultIndex.value] ?? searchResults.value[0]

  if (!targetResult) {
    return
  }

  await openSearchResult(targetResult.note.id)
}

function handleSearchKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closeSearchPanel()
    return
  }

  if (!showSearchPanel.value || searchLoading.value || searchResults.value.length === 0) {
    return
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeResultIndex.value = (activeResultIndex.value + 1) % searchResults.value.length
    return
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeResultIndex.value =
      (activeResultIndex.value - 1 + searchResults.value.length) % searchResults.value.length
  }
}

function handleSearchRetry() {
  cancelSearchBlurTimer()
  searchFocused.value = true
  scheduleSearch(0)
}

function handleSearchClear() {
  searchKeyword.value = ''
  activeResultIndex.value = 0
  resetSearchResults()
  closeSearchPanel()
  searchInputRef.value?.focus?.()
}

async function openSearchResult(id: number) {
  searchKeyword.value = ''
  closeSearchPanel()
  resetSearchResults()
  await router.push(`/notes/${id}`)
}

function handleSearchFocus() {
  cancelSearchBlurTimer()
  searchFocused.value = true
  if (searchKeyword.value.trim()) {
    scheduleSearch(0)
  }
}
</script>

<template>
  <form
    class="global-search"
    role="search"
    @submit.prevent="handleSearchSubmit"
    @focusin="handleSearchFocusIn"
    @focusout="handleSearchFocusOut"
    @pointerdown="handleSearchPointerDown"
    @pointerenter="handleSearchPointerEnter"
    @pointerleave="handleSearchPointerLeave"
    @keydown="handleSearchKeydown"
  >
    <el-input
      ref="searchInputRef"
      v-model="searchKeyword"
      clearable
      :prefix-icon="Search"
      placeholder="搜索笔记标题、作者或正文"
      aria-label="搜索全站笔记"
      @focus="handleSearchFocus"
      @clear="handleSearchClear"
    />

    <div v-if="showSearchPanel" class="search-panel">
      <SearchResultsPanel
        :loading="searchLoading"
        :error="searchError"
        :results="searchResults"
        :total="searchTotal"
        v-model:page="searchPage"
        :page-size="searchPageSize"
        :keyword="searchKeyword"
        :active-index="activeResultIndex"
        @active-change="activeResultIndex = $event"
        @retry="handleSearchRetry"
        @clear="handleSearchClear"
        @select="openSearchResult"
      />
    </div>
  </form>
</template>

<style scoped>
.global-search {
  position: relative;
  flex: 1 1 360px;
  min-width: 0;
  max-width: 480px;
}

.global-search :deep(.el-input__wrapper) {
  border-radius: var(--radius-md);
  background: var(--app-bg);
  box-shadow: 0 0 0 1px var(--app-border) inset;
  transition:
    background-color 160ms var(--ease-out),
    box-shadow 160ms var(--ease-out);
}

:global(html[data-theme='dark']) .global-search :deep(.el-input__wrapper) {
  background: var(--app-surface-soft);
}

.global-search :deep(.el-input__wrapper.is-focus) {
  background: var(--app-surface);
  box-shadow: 0 0 0 1px var(--app-focus) inset;
}

.search-panel {
  position: absolute;
  z-index: 40;
  top: calc(100% + 8px);
  right: 0;
  left: 0;
  overflow: hidden;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface);
  box-shadow: var(--app-shadow-popover);
}

@media (max-width: 767px) {
  .global-search {
    flex: 0 1 auto;
    width: 100%;
    max-width: none;
  }

  .global-search :deep(.el-input__wrapper) {
    min-height: var(--touch-target-min);
  }
}

@media (prefers-reduced-motion: reduce) {
  .global-search :deep(.el-input__wrapper) {
    transition: none;
  }
}
</style>
