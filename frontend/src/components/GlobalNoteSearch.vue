<script setup lang="ts">
import Fuse from 'fuse.js'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import { listNoteSearchIndex } from '@/api/note'
import type { NoteSearchItem } from '@/types/note'

const route = useRoute()
const router = useRouter()
const searchKeyword = ref('')
const searchFocused = ref(false)
const searchLoading = ref(false)
const searchError = ref('')
const searchIndex = ref<NoteSearchItem[]>([])

const searchFuse = computed(() => {
  return new Fuse(searchIndex.value, {
    keys: [
      { name: 'title', weight: 0.5 },
      { name: 'username', weight: 0.25 },
      { name: 'content', weight: 0.25 },
    ],
    threshold: 0.35,
    ignoreLocation: true,
    includeMatches: true,
    minMatchCharLength: 1,
  })
})

const searchResults = computed(() => {
  const keyword = searchKeyword.value.trim()

  if (!keyword) {
    return []
  }

  return searchFuse.value.search(keyword, { limit: 6 }).map((result) => ({
    note: result.item,
    matchedField: getMatchedField(result.matches),
    snippet: getSearchSnippet(result.item, result.matches),
  }))
})

const showSearchPanel = computed(() => {
  return searchFocused.value && Boolean(searchKeyword.value.trim())
})

onMounted(() => {
  void loadSearchIndex()
})

watch(
  () => route.fullPath,
  () => {
    searchFocused.value = false
  },
)

async function loadSearchIndex() {
  searchLoading.value = true
  searchError.value = ''

  try {
    searchIndex.value = await listNoteSearchIndex()
  } catch (error) {
    searchIndex.value = []
    searchError.value = error instanceof Error ? error.message : '搜索索引加载失败'
  } finally {
    searchLoading.value = false
  }
}

function getMatchedField(matches: unknown) {
  const matchList = Array.isArray(matches) ? matches : []
  const firstMatch = matchList[0] as { key?: string } | undefined

  if (firstMatch?.key === 'title') {
    return '标题'
  }

  if (firstMatch?.key === 'username') {
    return '作者'
  }

  return '正文'
}

function getSearchSnippet(note: NoteSearchItem, matches: unknown) {
  const matchList = Array.isArray(matches) ? matches : []
  const contentMatch = matchList.find((match) => {
    return (match as { key?: string }).key === 'content'
  }) as { indices?: [number, number][] } | undefined

  if (contentMatch?.indices?.[0]) {
    return excerptText(note.content, contentMatch.indices[0][0])
  }

  return excerptText(note.content || note.title, 0)
}

function excerptText(value: string, matchStart: number) {
  const plainText = value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const start = Math.max(0, matchStart - 24)
  const snippet = plainText.slice(start, start + 76)

  return `${start > 0 ? '...' : ''}${snippet}${start + 76 < plainText.length ? '...' : ''}`
}

function handleSearchBlur() {
  window.setTimeout(() => {
    searchFocused.value = false
  }, 160)
}

async function handleSearchSubmit() {
  const firstResult = searchResults.value[0]

  if (!firstResult) {
    return
  }

  await openSearchResult(firstResult.note.id)
}

async function openSearchResult(id: number) {
  searchKeyword.value = ''
  searchFocused.value = false
  await router.push(`/notes/${id}`)
}
</script>

<template>
  <form class="global-search" role="search" @submit.prevent="handleSearchSubmit">
    <el-input
      v-model="searchKeyword"
      clearable
      :prefix-icon="Search"
      placeholder="搜索标题、作者、正文"
      @focus="searchFocused = true"
      @blur="handleSearchBlur"
      @clear="searchFocused = false"
    />

    <div v-if="showSearchPanel" class="search-panel">
      <p v-if="searchLoading" class="search-state">正在建立搜索索引...</p>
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
            {{ result.matchedField }} · {{ result.note.username }} · {{ result.note.courseName }}
          </span>
          <span class="search-result-snippet">{{ result.snippet }}</span>
        </button>
      </template>

      <p v-else class="search-state">没有匹配的笔记</p>
    </div>
  </form>
</template>

<style scoped>
.global-search {
  position: relative;
  flex: 1 1 420px;
  max-width: 560px;
}

.global-search :deep(.el-input__wrapper) {
  border-radius: 8px;
  background: #f5f7f9;
  box-shadow: 0 0 0 1px #dfe6ee inset;
}

.global-search :deep(.el-input__wrapper.is-focus) {
  background: #ffffff;
  box-shadow: 0 0 0 1px #2f6f73 inset;
}

.search-panel {
  position: absolute;
  z-index: 20;
  top: calc(100% + 8px);
  right: 0;
  left: 0;
  overflow: hidden;
  border: 1px solid #d9e1e8;
  border-radius: 8px;
  background: #ffffff;
  box-shadow: 0 14px 34px rgb(23 32 38 / 14%);
}

.search-state {
  margin: 0;
  padding: 14px 16px;
  color: #66717d;
  font-size: 14px;
}

.search-error {
  color: #b42318;
}

.search-result {
  display: grid;
  width: 100%;
  gap: 5px;
  border: 0;
  border-bottom: 1px solid #edf1f5;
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
  background: #eef4f1;
}

.search-result-title {
  overflow: hidden;
  color: #172026;
  font-weight: 700;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-result-meta,
.search-result-snippet {
  overflow: hidden;
  color: #66717d;
  font-size: 13px;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-result-meta {
  color: #2f6f73;
  font-weight: 700;
}

@media (max-width: 640px) {
  .global-search {
    width: 100%;
    max-width: none;
  }
}
</style>
