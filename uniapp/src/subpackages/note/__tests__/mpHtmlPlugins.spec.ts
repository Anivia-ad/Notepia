import { beforeAll, describe, expect, it } from 'vitest'
import { installUniMock } from '@/test/uniMock'
import type HighlightPluginType from '../components/mp-html/highlight/index.js'
import type { HighlightNode, HighlightPluginVm } from '../components/mp-html/highlight/index.js'

let insertChineseBoldBoundary: (content: string) => string
let HighlightPlugin: typeof HighlightPluginType

function collectText(nodes: HighlightNode[] | undefined): string {
  if (!nodes) {
    return ''
  }
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return node.text ?? ''
      }
      return collectText(node.children)
    })
    .join('')
}

function collectSpanClasses(nodes: HighlightNode[] | undefined): string[] {
  if (!nodes) {
    return []
  }
  const classes: string[] = []
  for (const node of nodes) {
    if (node.attrs?.class) {
      classes.push(node.attrs.class)
    }
    if (node.children) {
      classes.push(...collectSpanClasses(node.children))
    }
  }
  return classes
}

describe('mp-html markdown & highlight plugins', () => {
  beforeAll(async () => {
    installUniMock()
    const mdModule: { insertChineseBoldBoundary: (content: string) => string } =
      await import('../components/mp-html/markdown/index.js')
    const hlModule: { default: typeof HighlightPluginType } =
      await import('../components/mp-html/highlight/index.js')
    insertChineseBoldBoundary = mdModule.insertChineseBoldBoundary
    HighlightPlugin = hlModule.default
  })

  it('inserts zero-width boundary only outside fenced code blocks and inline backticks on single-line bold', () => {
    const input = [
      '这是**重点**，请记住。',
      '行内代码 `const s = "**不应修改**，保留"` 和双反引号 ``**a**；`` 不受影响。',
      '跨行 **未闭合',
      '另一行**，不应匹配。',
      '```md',
      '**围栏内**，不应插入实体。',
      '```',
      '~~~text',
      '**波浪围栏内**：也不应插入。',
      '~~~',
    ].join('\n')

    const output = insertChineseBoldBoundary(input)
    expect(output).toContain('这是**重点**&#8203;，请记住。')
    expect(output).toContain('`const s = "**不应修改**，保留"`')
    expect(output).toContain('``**a**；``')
    expect(output).toContain('跨行 **未闭合\n另一行**，不应匹配。')
    expect(output).toContain('```md\n**围栏内**，不应插入实体。\n```')
    expect(output).toContain('~~~text\n**波浪围栏内**：也不应插入。\n~~~')
  })

  it('preserves literal "token " substrings inside highlighted code and does not reset imgList._unloadimgs', () => {
    const imgList = Object.assign(['https://example.com/a.png'], { _unloadimgs: 2 })
    const vm: HighlightPluginVm = {
      tagStyle: {},
      containerStyle: '',
      selectable: true,
      imgList,
      getText(nodes) {
        return collectText(nodes)
      },
    }

    const plugin = new HighlightPlugin(vm)
    const codeText = 'const label = "token value";\nreturn label;'
    const preNode: HighlightNode = {
      name: 'pre',
      attrs: { class: 'md-pre' },
      children: [
        {
          name: 'code',
          attrs: { class: 'md-code language-ts' },
          children: [{ type: 'text', attrs: {}, text: codeText }],
        },
      ],
    }

    plugin.onParse(preNode, {
      options: { editable: false },
      expose() {},
    })

    expect(vm.imgList?._unloadimgs).toBe(2)
    expect(preNode.attrs.class).toBe('hl-pre')
    const codeNode = preNode.children?.[0]
    expect(codeNode?.attrs.class).toBe('hl-code')

    const renderedText = collectText(codeNode?.children)
    expect(renderedText).toContain('"token value"')
    expect(renderedText).not.toContain('hl-value')

    const classes = collectSpanClasses(codeNode?.children)
    expect(classes.some((c) => c.includes('hl-keyword'))).toBe(true)
    expect(classes.some((c) => c.includes('hl-string'))).toBe(true)
  })
})
