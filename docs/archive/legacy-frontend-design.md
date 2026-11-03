下面给你一版可直接落地的方案，目标是把现在这个项目重构成 Vue 3 + Vite + TypeScript + Pinia + Vue Router 4 的前端结构，
  同时保持你现有后端接口还能逐步兼容。

  目录树
  我建议用“app / shared / entities / features / pages / widgets”这类分层，避免继续把业务全塞进 views、network、store。

  note-front/
    public/
    src/
      app/
        main.ts
        App.vue
        router/
          index.ts
          guards.ts
          routes/
            public.ts
            protected.ts
        providers/
          pinia.ts
          query.ts
        styles/
          index.scss
          tokens.scss

      shared/
        api/
          client.ts
          types.ts
          error.ts
        config/
          env.ts
        lib/
          storage.ts
          dayjs.ts
          markdown.ts
        composables/
          useAsyncState.ts
          usePagination.ts
        ui/
          base-button/
          base-dialog/
          base-empty/
          base-loading/
        constants/
          route.ts
          auth.ts
        types/
          common.ts
    
      entities/
        user/
          model/
            types.ts
            mapper.ts
          api/
            user.api.ts
          ui/
            UserAvatar.vue
        note/
          model/
            types.ts
            mapper.ts
          api/
            note.api.ts
          ui/
            NoteCard.vue
            NoteMeta.vue
        comment/
          model/
            types.ts
          api/
            comment.api.ts
          ui/
            CommentItem.vue
        group/
          model/
            types.ts
          api/
            group.api.ts
    
      features/
        auth/
          model/
            auth.store.ts
            useAuth.ts
            types.ts
          api/
            auth.api.ts
          lib/
            token-manager.ts
            auth-guard.ts
          ui/
            LoginForm.vue
            RegisterForm.vue
        note-editor/
          model/
            useNoteEditor.ts
            schema.ts
          api/
            note-editor.api.ts
          ui/
            NoteEditorForm.vue
            MarkdownEditor.vue
            TagSelector.vue
        note-list/
          model/
            useNoteList.ts
          ui/
            NoteList.vue
            NoteListFilters.vue
        note-comment/
          model/
            useComments.ts
          api/
            comment-actions.api.ts
          ui/
            CommentList.vue
            CommentComposer.vue
        note-like/
          model/
            useNoteLike.ts
        note-collect/
          model/
            useNoteCollect.ts
        profile-notes/
          model/
            useProfileNotes.ts
        profile-collect/
          model/
            useProfileCollect.ts
    
      widgets/
        app-header/
          AppHeader.vue
        app-footer/
          AppFooter.vue
        note-detail/
          NoteDetailLayout.vue
        self-sidebar/
          SelfSidebar.vue
    
      pages/
        home/
          HomePage.vue
        login/
          LoginPage.vue
        register/
          RegisterPage.vue
        note-detail/
          NoteDetailPage.vue
        submit-note/
          SubmitNotePage.vue
        self-notes/
          SelfNotesPage.vue
        self-collect/
          SelfCollectPage.vue
        self-award/
          SelfAwardPage.vue
        group/
          GroupPage.vue
        not-found/
          NotFoundPage.vue

  这套结构的关键点：

  - shared 放无业务归属的基础能力
  - entities 放“用户/笔记/评论”这类稳定领域对象
  - features 放一个明确动作或用例，比如登录、发笔记、点赞、收藏
  - widgets 放页面级组合块，比如头部、侧栏、详情布局
  - pages 只做路由入口和页面编排

  ———

  登录链路
  我建议把登录彻底改成“authStore + tokenManager + apiClient”三段式，而不是像现在那样把 localStorage、请求拦截、页面跳转
  都混在页面组件里。

  1. 路由入口

  - /login 对应 pages/login/LoginPage.vue
  - 页面只渲染 features/auth/ui/LoginForm.vue
  - 页面本身不直接发请求，不直接写 localStorage

  <!-- pages/login/LoginPage.vue -->
  <script setup lang="ts">
  import LoginForm from '@/features/auth/ui/LoginForm.vue'
  </script>

  <template>
    <LoginForm />
  </template>

  2. 登录表单
    LoginForm.vue 负责：

  - 收集 userId/password
  - 表单校验
  - 调用 authStore.login(payload)

  const authStore = useAuthStore()

  const onSubmit = handleSubmit(async (values) => {
    await authStore.login(values)
    router.replace(route.query.redirect?.toString() || '/')
  })

  3. Auth Store
    features/auth/model/auth.store.ts 负责：

  - 当前用户 currentUser
  - 当前 access token 状态
  - login/logout/refresh/bootstrapSession

  type AuthState = {
    currentUser: User | null
    accessToken: string | null
    initialized: boolean
  }

  关键动作：

  - login(credentials)：
      - 调 auth.api.ts -> POST /login
      - 拿到 user/token/refreshToken
      - accessToken 存内存
      - refreshToken 优先放 cookie；如果后端暂时不改，只能临时放 storage
      - currentUser 放 Pinia
  - refresh()：
      - 调 POST /refresh-token
      - 更新 access token
  - logout()：
      - 清空 store
      - 清空 token 持久化
      - 跳登录页
  - bootstrapSession()：
      - 应用启动时尝试恢复登录态
      - 如果只有 refresh token，就 silent refresh
      - 恢复失败则视为未登录

  4. API Client
    shared/api/client.ts 统一处理：

  - baseURL
  - timeout
  - request headers
  - 401 处理
  - 刷新队列

  建议职责边界如下：

  - client.ts 只认一个 getAccessToken()
  - 不直接依赖页面
  - 遇到 401 时调用 authStore.refresh() 或 token manager
  - 刷新成功后重放原请求
  - 刷新失败则触发 logout

  这样“token 过期”是基础设施逻辑，不会污染页面组件。

  5. 路由守卫
    app/router/guards.ts 只做访问控制：

  - meta.requiresAuth
  - meta.guestOnly

  逻辑建议：

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  if (to.meta.guestOnly && authStore.isAuthenticated) {
    return { path: '/' }
  }

  不要在守卫里写复杂的消息提示、不要重复 next()，也不要自己去读 localStorage。

  6. 应用启动流程
    main.ts：

  1. 创建 app
  2. 注册 Pinia / Router
  3. 在挂载前执行 await authStore.bootstrapSession()
  4. 再 app.mount('#app')

  这样刷新页面后，登录态恢复是稳定的，不会出现“明明有 token 但首屏闪跳”的问题。

  ———

  笔记模块拆分方案
  这个项目最核心的是笔记，所以不要再做成一个庞大的 notes/Index.vue。应该拆成“实体 + 功能 + 页面”。

  ### 1. Note 实体层

  entities/note 只管“笔记是什么”：

  - types.ts
  - mapper.ts
  - note.api.ts
  - NoteCard.vue
  - NoteMeta.vue

  例如类型定义：

  export interface Note {
    id: string
    title: string
    content: string
    summary: string
    authorId: string
    authorName: string
    likeCount: number
    collectCount: number
    commentCount: number
    createdTime: string
    tags: string[]
  }

  mapper.ts 用来把后端返回字段转成前端统一模型，避免页面直接耦合后端字段格式。

  ### 2. 笔记列表 feature

  适用于首页、分组页、我的笔记、收藏页。

  features/note-list：

  - useNoteList.ts
  - NoteList.vue
  - NoteListFilters.vue

  职责：

  - 查询参数管理
  - 分页
  - 排序
  - 搜索关键字
  - 标签过滤

  页面只传入“数据来源模式”：

  - 首页：latest
  - 分组：groupId
  - 我的笔记：mine
  - 收藏：collect

  ### 3. 笔记详情 feature

  详情页不要把所有逻辑写在一个组件里。建议拆成：

  - widgets/note-detail/NoteDetailLayout.vue
  - entities/note/ui/NoteMeta.vue
  - features/note-like
  - features/note-collect
  - features/note-comment

  详情页 pages/note-detail/NoteDetailPage.vue 负责：

  - 读取 route.params.id
  - 拉取 note detail
  - 组合子模块

  结构大概是：

  <template>
    <NoteDetailLayout>
      <NoteMeta :note="note" />
      <NoteContent :content="note.content" />
      <NoteActions />
      <CommentComposer v-if="authStore.isAuthenticated" />
      <CommentList />
    </NoteDetailLayout>
  </template>

  ### 4. 笔记编辑 feature

  “发笔记/编辑笔记”应该是独立业务模块 features/note-editor，里面至少有：

  - schema.ts：标题、正文、标签、分组校验
  - useNoteEditor.ts：创建模式 / 编辑模式复用
  - NoteEditorForm.vue
  - MarkdownEditor.vue
  - TagSelector.vue

  这样提交笔记和编辑笔记就能共用一套编辑器逻辑，而不是两套页面复制。

  建议 useNoteEditor.ts 暴露：

  const {
    form,
    isSubmitting,
    isEditMode,
    loadInitialData,
    submitDraft,
    publishNote
  } = useNoteEditor()

  ### 5. 评论模块

  features/note-comment 拆成：

  - CommentList.vue
  - CommentComposer.vue
  - useComments.ts

  评论列表和评论提交状态应独立管理，不应该跟笔记详情主组件绑死。这样后续你要加“删除评论”“回复评论”“点赞评论”，扩展点会很
  清楚。

  ### 6. 个人中心模块

  不要把“我的笔记 / 收藏 / 奖励”塞在一个大页面里。拆成独立 page：

  - pages/self-notes/SelfNotesPage.vue
  - pages/self-collect/SelfCollectPage.vue
  - pages/self-award/SelfAwardPage.vue

  复用：

  - widgets/self-sidebar/SelfSidebar.vue
  - features/profile-notes
  - features/profile-collect

  ———

  一个典型页面会怎么拼
  以“笔记详情页”为例：

  - pages/note-detail/NoteDetailPage.vue
      - 页面入口
      - 获取 id
      - 调 entities/note/api.getNoteDetail
  - widgets/note-detail/NoteDetailLayout.vue
      - 页面结构布局
  - entities/note/ui/NoteMeta.vue
      - 标题、作者、时间、标签
  - features/note-like
      - 点赞动作
  - features/note-collect
      - 收藏动作
  - features/note-comment
      - 评论列表与提交

  页面文件只负责“拼装”，不直接实现所有业务细节。

  ———

  重构后最关键的几条原则

  1. 页面不直接操作 localStorage，统一交给 auth 层。
  2. 页面不直接写请求细节，统一走 api/composable/store。
  3. store 不存所有服务端数据，只存真正的全局状态。
  4. 大组件拆成 page + feature + entity + shared ui。
  5. 所有接口返回值做 TypeScript 类型定义和字段映射。
  6. 路由守卫只做访问控制，不做复杂业务。

  ———

  最适合这个仓库的落地顺序

  1. 先建新目录结构与基础壳子：Vite + Vue3 + TS + Pinia + Router
  2. 先迁登录链路：authStore + client.ts + route guards
  3. 再迁首页笔记列表和详情页
  4. 再迁发笔记编辑器
  5. 最后迁个人中心、收藏、奖励等次级页面

  如果你要，我下一步可以直接继续给你一份：

  - “路由表设计”
  - “Pinia stores 列表”
  - “API types 和接口文件草图”
  - “登录模块与笔记模块的代码骨架”

  这样你就可以按这个方案开始实际重构。