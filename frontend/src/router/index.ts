import { isLoggedIn } from '@/utils/auth'
import { createRouter, createWebHistory } from 'vue-router'
import PersonalCenter from '@/views/user/PersonalCenter.vue'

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
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('@/views/auth/ResetPasswordView.vue'),
      meta: {
        publicOnly: true,
      },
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
      path: '/notes/:id',
      name: 'noteDetail',
      component: () => import('@/views/notes/NoteDetailView.vue'),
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
      path:'/user/my-notes',
      name:'MyCourseNotes',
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

// 每次页面跳转前，先检查用户是否有权限进入目标页面。
router.beforeEach((to) => {
  // 需要登录的页面，未登录就去登录页
  if (to.meta.requireAuth && !isLoggedIn()) {
    return {
      path: '/login',
      query: { redirect: to.fullPath },
    }
  }

  // 只给未登录用户看的页面，已登录就去课程页
  if (to.meta.publicOnly && isLoggedIn()) {
    return '/courses'
  }
})

export default router
