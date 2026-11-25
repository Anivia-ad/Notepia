/// <reference types="@dcloudio/types" />
import 'vue'

declare module 'vue' {
  type UniHooks = App.AppInstance & Page.PageInstance

  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface ComponentCustomOptions extends UniHooks {}

  interface GlobalComponents {
    AppButton: typeof import('./src/components/AppButton.vue')['default']
    AppCard: typeof import('./src/components/AppCard.vue')['default']
    AppEmptyState: typeof import('./src/components/AppEmptyState.vue')['default']
    AppTag: typeof import('./src/components/AppTag.vue')['default']
  }
}
