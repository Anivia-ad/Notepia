import { defineComponent, type PropType } from 'vue'
import { MdPreview } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import type { LocalAiChatMessage } from '@/composables/useNoteAiChat'

export default defineComponent({
  name: 'AiMessageItem',
  props: {
    message: {
      type: Object as PropType<LocalAiChatMessage>,
      required: true,
    },
    markdownTheme: {
      type: String as PropType<'light' | 'dark'>,
      required: true,
    },
    markdownPreviewTheme: {
      type: String,
      required: true,
    },
    markdownCodeTheme: {
      type: String,
      required: true,
    },
  },
  setup(props) {
    return () => {
      const { message } = props
      const isUser = message.role === 'user'

      return (
        <article class={['ai-message', message.role, message.status]}>
          <div class="ai-message-role">{isUser ? '我' : 'AI'}</div>
          {isUser ? (
            <p class="ai-message-content">
              {message.content || (message.pending ? '正在生成...' : '')}
            </p>
          ) : (
            <div class="ai-message-content markdown-answer">
              {message.content ? (
                <MdPreview
                  modelValue={message.content}
                  language="zh-CN"
                  theme={props.markdownTheme}
                  previewTheme={props.markdownPreviewTheme}
                  codeTheme={props.markdownCodeTheme}
                />
              ) : message.pending ? (
                <span>正在生成...</span>
              ) : null}
            </div>
          )}
        </article>
      )
    }
  },
})
