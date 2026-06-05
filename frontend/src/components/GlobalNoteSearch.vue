<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import { useNoteSearch } from '@/composables/useNoteSearch'

const route = useRoute()
const router = useRouter()
const searchFocused = ref(false)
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

  const firstResult = searchResults.value[0]

  if (!firstResult) {
    return
  }

  await openSearchResult(firstResult.note.id)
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
  >
    <el-input
      v-model="searchKeyword"
      clearable
      :prefix-icon="Search"
      placeholder="搜索标题、作者、正文"
      @focus="handleSearchFocus"
      @clear="closeSearchPanel"
    />

    <div v-if="showSearchPanel" class="search-panel">
      <p v-if="searchLoading" class="search-state">正在搜索笔记...</p>
      <p v-else-if="searchError" class="search-state search-error">{{ searchError }}</p>

      <template v-else-if="searchResults.length">
        <button
          v-for="result in searchResults"
          :key="result.note.id"
          class="search-result"
          type="button"
          @mousedown.prevent
          @click="openSearchResult(result.note.id)"
        >
          <span class="search-result-title">{{ result.note.title }}</span>
          <span class="search-result-meta">
            {{ result.note.username }} · {{ result.note.courseName }}
          </span>
          <span class="search-result-snippet">{{ result.snippet }}</span>
        </button>

        <el-pagination
          v-if="searchTotal > searchPageSize"
          v-model:current-page="searchPage"
          small
          :page-size="searchPageSize"
          :pager-count="5"
          :total="searchTotal"
          layout="prev, pager, next"
          class="search-pagination"
          @mousedown.prevent
        />
      </template>

      <p v-else class="search-state">没有匹配的笔记</p>
    </div>
  </form>
</template>

<style scoped>
.global-search {
  position: relative;
  flex: 1 1 420px;
  min-width: 0;
  max-width: 560px;
}

.global-search :deep(.el-input__wrapper) {
  border-radius: 8px;
  background: var(--app-bg);
  box-shadow: 0 0 0 1px var(--app-border) inset;
}

.global-search :deep(.el-input__wrapper.is-focus) {
  background: var(--app-surface);
  box-shadow: 0 0 0 1px var(--app-accent) inset;
}

.search-panel {
  position: absolute;
  z-index: 20;
  top: calc(100% + 8px);
  right: 0;
  left: 0;
  overflow: hidden;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-surface);
  box-shadow: 0 14px 34px rgb(23 32 38 / 14%);
}

.search-state {
  margin: 0;
  padding: 14px 16px;
  color: var(--app-muted);
  font-size: 14px;
}

.search-error {
  color: var(--app-danger);
}

.search-result {
  display: grid;
  width: 100%;
  gap: 5px;
  border: 0;
  border-bottom: 1px solid var(--app-border-soft);
  padding: 13px 16px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.search-result:last-child {
  border-bottom: 0;
}

.search-result:hover {
  background: var(--app-accent-soft);
}

.search-result-title {
  overflow: hidden;
  color: var(--app-heading);
  font-weight: 700;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-result-meta,
.search-result-snippet {
  overflow: hidden;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-result-meta {
  color: var(--app-accent);
  font-weight: 700;
}

.search-pagination {
  justify-content: center;
  padding: 8px 10px 10px;
  border-top: 1px solid var(--app-border-soft);
}

@media (max-width: 640px) {
  .global-search {
    flex: 0 1 auto;
    width: 100%;
    max-width: none;
  }
}
</style>
