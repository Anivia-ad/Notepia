declare module '*mp-html/mp-html.vue' {
  import type { DefineComponent } from 'vue'

  export interface MpHtmlProps {
    containerStyle?: string
    content?: string
    copyLink?: boolean | string
    domain?: string
    errorImg?: string
    lazyLoad?: boolean | string
    loadingImg?: string
    markdown?: boolean
    pauseVideo?: boolean | string
    previewImg?: boolean | string
    scrollTable?: boolean | string
    selectable?: boolean | string
    setTitle?: boolean | string
    showImgMenu?: boolean | string
    tagStyle?: Record<string, string>
    useAnchor?: boolean | number
  }

  const component: DefineComponent<MpHtmlProps>
  export default component
}

declare module '*mp-html/markdown/index.js' {
  export function insertChineseBoldBoundary(content: string): string

  export interface MarkdownPluginVm {
    markdown?: boolean
    _ids?: Record<string, string>
  }

  export default class MarkdownPlugin {
    vm: MarkdownPluginVm
    constructor(vm: MarkdownPluginVm)
    onUpdate(content: string): string | undefined
    onParse(
      node: { name?: string; attrs: Record<string, string> },
      vm: { options: { markdown?: boolean; useAnchor?: boolean | number } },
    ): void
  }
}

declare module '*mp-html/highlight/index.js' {
  export interface HighlightNode {
    name?: string
    type?: string
    text?: string
    c?: number
    attrs: Record<string, string>
    children?: HighlightNode[]
  }

  export interface HighlightPluginVm {
    tagStyle?: Record<string, string>
    containerStyle?: string
    selectable?: boolean | string
    imgList?: string[] & { _unloadimgs?: number }
    getText(nodes?: HighlightNode[]): string
  }

  export default class HighlightPlugin {
    vm: HighlightPluginVm
    constructor(vm: HighlightPluginVm)
    onParse(node: HighlightNode, vm: { options: { editable?: boolean }; expose(): void }): void
  }
}
