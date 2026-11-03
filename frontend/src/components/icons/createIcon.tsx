import { defineComponent, h, type SVGAttributes } from 'vue'

interface CreateIconOptions {
  svgAttrs: Record<string, string>
  pathAttrs: SVGAttributes
}

export function createIcon({ svgAttrs, pathAttrs }: CreateIconOptions) {
  return defineComponent({
    name: 'SvgIcon',
    setup() {
      return () => h('svg', svgAttrs, [h('path', pathAttrs)])
    },
  })
}
