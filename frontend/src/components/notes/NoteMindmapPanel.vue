<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Loading } from '@element-plus/icons-vue'
import { Transformer } from 'markmap-lib'
import { Markmap } from 'markmap-view'
import { useNoteMindmap } from '@/composables/useNoteMindmap'

const props = defineProps<{
  noteId: number
  loggedIn: boolean
}>()

const emit = defineEmits<{
  (e: 'require-login'): void
}>()

const mindmap = useNoteMindmap(
  computed(() => props.noteId),
  {
    enabled: computed(() => props.loggedIn),
    onRequireLogin: () => emit('require-login'),
  },
)

const { status, markdown, errorMessage, isLoading, hasResult } = mindmap.state
const { generate, markRenderError } = mindmap.actions

const svgRef = ref<SVGSVGElement | null>(null)
const transformer = new Transformer()
let markmapInstance: Markmap | null = null
let renderSeq = 0
let resizeObserver: ResizeObserver | null = null

function nextFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
}

function ensureResizeObserver(target: SVGSVGElement) {
  if (resizeObserver) {
    return
  }
  resizeObserver = new ResizeObserver(() => {
    if (!markmapInstance) {
      return
    }
    void markmapInstance.fit()
  })
  resizeObserver.observe(target)
}

const generateButtonText = computed(() => {
  if (isLoading.value) {
    return '生成中...'
  }
  return hasResult.value ? '重新生成' : '生成思维导图'
})

async function renderMindmap(content: string) {
  if (!content) {
    return
  }

  const currentSeq = ++renderSeq
  await nextTick()

  if (currentSeq !== renderSeq || !svgRef.value) {
    return
  }

  try {
    const { root } = transformer.transform(content)

    if (currentSeq !== renderSeq) {
      return
    }

    if (markmapInstance) {
      markmapInstance.setData(root)
      await nextFrame()
      if (currentSeq !== renderSeq) {
        return
      }
      await markmapInstance.fit()
      return
    }

    markmapInstance = Markmap.create(svgRef.value, undefined, root)
    ensureResizeObserver(svgRef.value)
    await nextFrame()
    if (currentSeq !== renderSeq || !markmapInstance) {
      return
    }
    await markmapInstance.fit()
  } catch (renderError) {
    if (currentSeq !== renderSeq) {
      return
    }
    const message =
      renderError instanceof Error ? renderError.message : '思维导图渲染失败'
    markRenderError(`思维导图渲染失败：${message}`)
    disposeMarkmap()
  }
}

function fitMindmap() {
  if (!markmapInstance) {
    return
  }
  void markmapInstance.fit()
}

function disposeMarkmap() {
  renderSeq += 1
  resizeObserver?.disconnect()
  resizeObserver = null
  markmapInstance?.destroy()
  markmapInstance = null
}

watch(
  () => markdown.value,
  (next) => {
    if (next && status.value === 'success') {
      void renderMindmap(next)
    } else {
      disposeMarkmap()
    }
  },
  { immediate: true },
)

watch(svgRef, (next) => {
  if (next && markdown.value && status.value === 'success' && !markmapInstance) {
    void renderMindmap(markdown.value)
  }
})

watch(
  () => props.noteId,
  () => {
    disposeMarkmap()
  },
)

onBeforeUnmount(() => {
  disposeMarkmap()
})
</script>

<template>
  <section class="note-mindmap-panel" aria-label="笔记思维导图">
    <div class="mindmap-toolbar">
      <p class="mindmap-hint">基于当前笔记内容生成结构化思维导图，可作为复习提纲使用。</p>
      <div class="mindmap-actions">
        <el-button v-if="hasResult" size="small" plain @click="fitMindmap">适配画布</el-button>
        <el-button
          type="primary"
          size="small"
          :loading="isLoading"
          :disabled="!loggedIn"
          @click="generate"
        >
          {{ generateButtonText }}
        </el-button>
      </div>
    </div>

    <el-alert
      v-if="!loggedIn"
      title="登录后可生成笔记思维导图"
      type="info"
      show-icon
      :closable="false"
      class="mindmap-alert"
    />

    <el-alert
      v-else-if="status === 'failed'"
      :title="errorMessage"
      type="error"
      show-icon
      :closable="false"
      class="mindmap-alert"
    />

    <div
      v-if="loggedIn"
      class="mindmap-stage"
      :class="{ 'is-empty': !hasResult }"
      tabindex="0"
      role="region"
      aria-label="思维导图画布"
    >
      <div v-if="status === 'idle'" class="mindmap-placeholder">
        点击右上角按钮，让 AI 基于当前笔记生成思维导图。
      </div>
      <div v-else-if="isLoading" class="mindmap-placeholder">
        <el-icon class="is-loading" aria-hidden="true"><Loading /></el-icon>
        <span>正在生成中，请稍候...</span>
      </div>
      <svg
        v-show="hasResult"
        ref="svgRef"
        class="mindmap-svg"
        role="img"
        aria-label="思维导图"
      ></svg>
    </div>
  </section>
</template>

<style scoped>
.note-mindmap-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: 12px 0 4px;
  gap: 12px;
}

.mindmap-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.mindmap-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.mindmap-hint {
  flex: 1 1 200px;
  min-width: 0;
  margin: 0;
  color: var(--app-muted);
  font-size: 13px;
  line-height: 1.45;
}

.mindmap-alert {
  margin: 0;
}

.mindmap-stage {
  position: relative;
  flex: 1;
  min-width: 0;
  max-width: 100%;
  min-height: 320px;
  border: 1px dashed var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface-soft);
  color: var(--app-text);
  overflow: hidden;
}

.mindmap-stage.is-empty {
  display: flex;
  align-items: center;
  justify-content: center;
}

.mindmap-placeholder {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--app-muted);
  font-size: 13px;
  text-align: center;
  padding: 12px 16px;
}

.mindmap-svg {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 320px;
  touch-action: none;
  color: var(--app-text);
  --markmap-text-color: var(--app-text);
}

.mindmap-svg :deep(text),
.mindmap-svg :deep(foreignObject) {
  color: var(--app-text);
  fill: var(--app-text);
}

@media (max-width: 767px) {
  .note-mindmap-panel {
    padding-bottom: max(8px, var(--safe-area-bottom));
  }

  .mindmap-actions :deep(.el-button) {
    min-height: var(--touch-target-min);
  }

  .mindmap-stage,
  .mindmap-svg {
    min-height: 260px;
  }
}
</style>
