import { defineComponent, type PropType } from 'vue'
import { ElPagination } from 'element-plus'
import type { NoteSearchItem } from '@/types/note'

interface SearchResultEntry {
  note: NoteSearchItem
  snippet: string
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
  },
  emits: {
    'update:page': (_page: number) => true,
    select: (_noteId: number) => true,
  },
  setup(props, { emit }) {
    return () => {
      if (props.loading) {
        return <p class="search-state">正在搜索笔记...</p>
      }

      if (props.error) {
        return <p class="search-state search-error">{props.error}</p>
      }

      if (props.results.length === 0) {
        return <p class="search-state">没有匹配的笔记</p>
      }

      return (
        <>
          {props.results.map((result) => (
            <button
              key={result.note.id}
              class="search-result"
              type="button"
              onMousedown={(event) => event.preventDefault()}
              onClick={() => emit('select', result.note.id)}
            >
              <span class="search-result-title">{result.note.title}</span>
              <span class="search-result-meta">
                {result.note.username} · {result.note.courseName}
              </span>
              <span class="search-result-snippet">{result.snippet}</span>
            </button>
          ))}

          {props.total > props.pageSize && (
            <ElPagination
              currentPage={props.page}
              {...{
                'onUpdate:current-page': (value: number) => emit('update:page', value),
                onMousedown: (event: MouseEvent) => event.preventDefault(),
              }}
              small
              pageSize={props.pageSize}
              pagerCount={5}
              total={props.total}
              layout="prev, pager, next"
              class="search-pagination"
            />
          )}
        </>
      )
    }
  },
})
