import { createRouter, createWebHistory } from 'vue-router'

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
      component: () => import('@/views/users/LoginView.vue'),
      meta: {
        publicOnlt: true,
      },
    },
    {
      path: '/courses',
      name: 'courses',
      component: () => import('@/views/users/CourseListView.vue'),
    },
    {
      path: '/notes',
      name: 'notes',
      component: () => import('@/views/users/NoteListView.vue'),
    },
    {
      path: '/notes/:id',
      name: 'noteDetail',
      component: () => import('@/views/users/NoteDetailView.vue'),
    }
  ],
})

export default router
