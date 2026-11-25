export interface LoginUser {
  token: string
  userId: number
  username: string
  email: string
  role: number
  avatar?: string | null
  nickname?: string | null
}
