import { defineComponent, nextTick, ref, watch, type PropType } from 'vue'
import { ElPagination } from 'element-plus'
import type { NoteSearchItem } from '@/types/note'
import { splitSearchHighlightSegments } from '@/utils/noteSearchSnippet'
import styles from './SearchResultsPanel.module.css'

interface SearchResultEntry {
  note: NoteSearchItem
  snippet: string
}

function renderHighlightedText(text: string, keyword: string) {
  return splitSearchHighlightSegments(text, keyword).map((segment, index) =>
    segment.matched ? (
      <mark key={`${index}-${segment.text}`} class={styles.mark}>
        {segment.text}
      </mark>
    ) : (
      segment.text
    ),
  )
}

function resolveAuthorName(note: NoteSearchItem) {
  return note.nickname?.trim() || note.username
}

export default defineComponent({
  name: 'SearchResultsPanel',
  props: {
    loading: { type: Boolean, required: true },
    error: { type: String, required: true },
    results: { type: Array as PropType<SearchResultEntry[]>, required: true },
    total: { type: Number, required: true },
    page: { type: Number, required: true },
    pageSize: { type: Number, required: true },
    keyword: { type: String, default: '' },
    activeIndex: { type: Number, default: 0 },
  },
  emits: {
    'update:page': (_page: number) => true,
    select: (_noteId: number) => true,
    retry: () => true,
    clear: () => true,
    'active-change': (_index: number) => true,
  },
  setup(props, { emit }) {
    const listRef = ref<HTMLUListElement | null>(null)

    watch(
      () => props.activeIndex,
      async (nextIndex) => {
        await nextTick()
        const activeButton = listRef.value?.querySelector<HTMLElement>(
          `[data-search-index="${nextIndex}"]`,
        )
        activeButton?.scrollIntoView?.({ block: 'nearest' })
      },
    )

    return () => {
      if (props.loading) {
        return (
          <div class={styles.panel}>
            <div
              class={styles.skeletonList}
              role="progressbar"
              aria-label="正在搜索笔记"
              aria-busy="true"
            >
              {[0, 1].map((item) => (
                <div key={item} class={styles.skeletonItem}>
                  <span class={[styles.skeletonLine, styles.skeletonTitle]} />
                  <span class={[styles.skeletonLine, styles.skeletonMeta]} />
                  <span class={[styles.skeletonLine, styles.skeletonBody]} />
                </div>
              ))}
            </div>
          </div>
        )
      }

      if (props.error) {
        return (
          <div class={styles.panel}>
            <div class={[styles.stateBox, styles.stateError]} role="alert">
              <p class={styles.stateText}>{props.error}</p>
              <button
                type="button"
                class={styles.stateAction}
                onMousedown={(event) => event.preventDefault()}
                onClick={() => emit('retry')}
              >
                重新搜索
              </button>
            </div>
          </div>
        )
      }

      if (props.results.length === 0) {
        const trimmedKeyword = props.keyword.trim()
        return (
          <div class={styles.panel}>
            <div class={styles.stateBox} role="status" aria-live="polite">
              <p class={styles.stateText}>
                {trimmedKeyword
                  ? `未找到与「${trimmedKeyword}」匹配的笔记`
                  : '没有匹配的笔记'}
              </p>
              <button
                type="button"
                class={styles.stateAction}
                onMousedown={(event) => event.preventDefault()}
                onClick={() => emit('clear')}
              >
                清空搜索
              </button>
            </div>
          </div>
        )
      }

      const totalPages = Math.max(1, Math.ceil(props.total / Math.max(1, props.pageSize)))

      return (
        <div class={styles.panel}>
          <div class={styles.header} aria-live="polite">
            <span>共找到 {props.total} 篇笔记</span>
            {totalPages > 1 && (
              <span>
                第 {props.page} / {totalPages} 页
              </span>
            )}
          </div>

          <ul ref={listRef} class={styles.list} role="list" aria-label="笔记搜索结果">
            {props.results.map((result, index) => (
              <li key={result.note.id} class={styles.item}>
                <button
                  type="button"
                  data-search-index={index}
                  class={[styles.result, index === props.activeIndex && styles.resultActive]}
                  onMousedown={(event) => event.preventDefault()}
                  onPointerenter={() => emit('active-change', index)}
                  onFocus={() => emit('active-change', index)}
                  onClick={() => emit('select', result.note.id)}
                >
                  <span class={styles.resultTitle}>
                    {renderHighlightedText(result.note.title, props.keyword)}
                  </span>

                  <span class={styles.resultMeta}>
                    {result.note.courseName && (
                      <>
                        <span class={styles.resultCourse}>{result.note.courseName}</span>
                        <span class={styles.resultSeparator} aria-hidden="true">
                          ·
                        </span>
                      </>
                    )}
                    <span>{resolveAuthorName(result.note)}</span>
                    {typeof result.note.viewCount === 'number' && (
                      <>
                        <span class={styles.resultSeparator} aria-hidden="true">
                          ·
                        </span>
                        <span>浏览 {result.note.viewCount}</span>
                      </>
                    )}
                  </span>

                  {result.snippet && (
                    <span class={styles.resultSnippet}>
                      {renderHighlightedText(result.snippet, props.keyword)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>

          {props.total > props.pageSize && (
            <div class={styles.footer}>
              <ElPagination
                currentPage={props.page}
                {...{
                  'onUpdate:current-page': (value: number) => emit('update:page', value),
                  onMousedown: (event: MouseEvent) => event.preventDefault(),
                }}
                size="small"
                pageSize={props.pageSize}
                pagerCount={5}
                total={props.total}
                layout="prev, pager, next"
                class={styles.pagination}
              />
            </div>
          )}
        </div>
      )
    }
  },
})
