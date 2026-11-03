import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getUserNotes, getUserProfile, getUserStats } from '@/api/user'
import type { NoteListItem } from '@/types/note'
import type { UserProfile, UserStats } from '@/types/user'

const defaultUserProfile: UserProfile = {
  userId: 0,
  username: '',
  email: '',
  avatar: '',
  role: 0,
}

const defaultUserStats: UserStats = {
  totalNotes: 0,
  totalViews: 0,
  totalCollections: 0,
}

export function usePersonalCenter() {
  const userInfo = ref<UserProfile>({ ...defaultUserProfile })
  const userStats = ref<UserStats>({ ...defaultUserStats })
  const notes = ref<NoteListItem[]>([])
  const notesLoading = ref(false)
  const searchQuery = ref('')

  const displayedNotes = computed(() => {
    const keyword = searchQuery.value.trim().toLowerCase()

    if (!keyword) {
      return notes.value
    }

    return notes.value.filter((note) => note.title.toLowerCase().includes(keyword))
  })

  const hasNotes = computed(() => notes.value.length > 0)
  const roleLabel = computed(() => (userInfo.value.role === 1 ? '管理员' : '学生'))

  async function loadUserProfile() {
    try {
      userInfo.value = await getUserProfile()
    } catch (error) {
      const msg = error instanceof Error ? error.message : '用户信息加载失败'
      ElMessage.error(msg)
    }
  }

  async function loadUserStats() {
    try {
      userStats.value = await getUserStats()
    } catch (error) {
      console.error('用户统计数据加载失败:', error)
    }
  }

  async function loadUserNotes() {
    notesLoading.value = true
    try {
      notes.value = await getUserNotes()
    } catch (error) {
      ElMessage.error('笔记加载失败')
      console.error('获取用户笔记失败:', error)
    } finally {
      notesLoading.value = false
    }
  }

  onMounted(() => {
    void loadUserProfile()
    void loadUserStats()
    void loadUserNotes()
  })

  function removeUserNote(id: number) {
    notes.value = notes.value.filter((note) => note.id !== id)
  }

  async function refreshUserNotes() {
    await Promise.all([loadUserNotes(), loadUserStats()])
  }

  return {
    displayedNotes,
    hasNotes,
    notes,
    notesLoading,
    removeUserNote,
    refreshUserNotes,
    roleLabel,
    searchQuery,
    userInfo,
    userStats,
  }
}
