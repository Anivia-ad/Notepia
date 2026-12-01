import { useAuthStore } from '@/stores/auth'
import {
  createRouter,
  createWebHistory,
  type NavigationFailure,
  type RouteLocationNormalized,
  type RouteLocationRaw,
} from 'vue-router'
import PersonalCenter from '@/views/user/PersonalCenter.vue'
import { DEFAULT_OAUTH_REDIRECT, isAdminRoutePath } from '@/utils/oauthRedirect'
import { beginWeChatShareNavigation, initWeChatShare, isWeChatBrowser } from '@/utils/wechat'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/courses',
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/auth/LoginView.vue'),
      meta: {
        publicOnly: true,
      },
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('@/views/auth/RegisterView.vue'),
      meta: {
        publicOnly: true,
      },
    },
    {
      path: '/oauth/callback',
      name: 'oauthCallback',
      component: () => import('@/views/auth/OAuthCallbackView.vue'),
    },
    {
      path: '/admin/login',
      name: 'adminLogin',
      component: () => import('@/views/admin/AdminLoginView.vue'),
      meta: {
        adminPublicOnly: true,
      },
    },
    {
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('@/views/auth/ResetPasswordView.vue'),
      meta: {
        publicOnly: true,
      },
    },
    {
      path: '/admin',
      component: () => import('@/views/admin/AdminLayout.vue'),
      redirect: '/admin/dashboard',
      meta: {
        requireAuth: true,
        requireAdmin: true,
      },
      children: [
        {
          path: 'dashboard',
          name: 'adminDashboard',
          component: () => import('@/views/admin/DashboardView.vue'),
          meta: {
            title: '数据概览',
            requireAuth: true,
            requireAdmin: true,
          },
        },
        {
          path: 'notes',
          name: 'adminNotes',
          component: () => import('@/views/admin/AdminNotesView.vue'),
          meta: {
            title: '笔记管理',
            requireAuth: true,
            requireAdmin: true,
          },
        },
        {
          path: 'comments',
          name: 'adminComments',
          component: () => import('@/views/admin/AdminCommentsView.vue'),
          meta: {
            title: '评论管理',
            requireAuth: true,
            requireAdmin: true,
          },
        },
        {
          path: 'courses',
          name: 'adminCourses',
          component: () => import('@/views/admin/AdminCoursesView.vue'),
          meta: {
            title: '课程管理',
            requireAuth: true,
            requireAdmin: true,
          },
        },
      ],
    },

    {
      path: '/courses',
      name: 'courses',
      component: () => import('@/views/courses/CourseListView.vue'),
    },
    {
      path: '/notes',
      name: 'notes',
      component: () => import('@/views/notes/NoteListView.vue'),
    },
    {
      path: '/about',
      name: 'about',
      component: () => import('@/views/about/AboutView.vue'),
      meta: {
        title: '关于我们',
      },
    },
    {
      path: '/ai-chat',
      name: 'aiChatEntry',
      component: () => import('@/views/notes/NoteToolEntryView.vue'),
      meta: {
        assistantTab: 'chat',
        title: 'AI 对话研讨',
      },
    },
    {
      path: '/mindmap',
      name: 'mindmapEntry',
      component: () => import('@/views/notes/NoteToolEntryView.vue'),
      meta: {
        assistantTab: 'mindmap',
        title: '思维导图导览',
      },
    },
    {
      path: '/notes/:id',
      name: 'noteDetail',
      component: () => import('@/views/notes/NoteDetailView.vue'),
      meta: {
        customWeChatShare: true,
      },
    },
    {
      path: '/note/publish',
      name: 'notePublish',
      component: () => import('@/views/notes/NotePublishView.vue'),
      meta: {
        requireAuth: true,
      },
    },
    {
      path: '/notes/:id/edit',
      name: 'noteEdit',
      component: () => import('@/views/notes/NoteEditView.vue'),
      meta: {
        requireAuth: true,
      },
    },
    {
      path: '/user/personal-center',
      name: 'PersonalCenter',
      component: PersonalCenter,
      meta: {
        requireAuth: true,
      },
    },
    {
      path: '/user/update',
      name: 'UserUpdate',
      component: () => import('@/views/user/UpdateView.vue'),
      meta: {
        requireAuth: true,
      },
    },
    {
      path: '/user/my-notes',
      name: 'MyCourseNotes',
      component: () => import('@/views/user/MyCourseNotes.vue'),
      meta: {
        requireAuth: true,
      },
    },
    {
      path: '/user/security',
      name: 'SecuritySettings',
      component: () => import('@/views/user/SecuritySettings.vue'),
      meta: {
        requireAuth: true,
      },
    },
  ],
})

export interface NavigationAuthState {
  isLoggedIn: boolean
  isAdminLoggedIn: boolean
  isWeChat: boolean
}

export function resolveNavigationRedirect(
  to: Pick<RouteLocationNormalized, 'path' | 'fullPath' | 'meta'>,
  state: NavigationAuthState,
): RouteLocationRaw | undefined {
  const isAdminRoute = isAdminRoutePath(to.path)

  if (state.isWeChat && isAdminRoute) {
    return DEFAULT_OAUTH_REDIRECT
  }

  // 需要登录的页面，未登录就去登录页
  if (to.meta.requireAuth && isAdminRoute && !state.isAdminLoggedIn) {
    return {
      path: '/admin/login',
      query: { redirect: to.fullPath },
    }
  }

  if (to.meta.requireAuth && !isAdminRoute && !state.isLoggedIn) {
    return {
      path: '/login',
      query: { redirect: to.fullPath },
    }
  }

  if (to.meta.adminPublicOnly && state.isAdminLoggedIn) {
    return '/admin/dashboard'
  }

  if (to.meta.requireAdmin && !state.isAdminLoggedIn) {
    return '/admin/login'
  }

  // 只给未登录用户看的页面，已登录就去课程页
  if (to.meta.publicOnly && state.isLoggedIn) {
    return '/courses'
  }

  return undefined
}

// 每次页面跳转前，先检查用户是否有权限进入目标页面。
router.beforeEach((to) => {
  const authStore = useAuthStore()
  return resolveNavigationRedirect(to, {
    isLoggedIn: authStore.isLoggedIn,
    isAdminLoggedIn: authStore.isAdminLoggedIn,
    isWeChat: isWeChatBrowser(),
  })
})

export function syncWeChatShareAfterNavigation(
  to: RouteLocationNormalized,
  failure?: NavigationFailure | Error | void,
) {
  if (failure || !isWeChatBrowser()) {
    return
  }
  beginWeChatShareNavigation()
  if (!to.meta.customWeChatShare) {
    void initWeChatShare()
  }
}

router.afterEach((to, _from, failure) => {
  syncWeChatShareAfterNavigation(to, failure)
})

export default router
