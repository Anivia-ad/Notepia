import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/courses',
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
  ],
})

export default router
