export interface LoginUser {
  token: string
  userId: number
  username: string
  email: string
  role: number
  avatar?: string | null
}

export interface UserProfile {
  userId: number
  username: string
  signature: string
  avatar: string
  followers: number
  following: number
}

export interface UserStats {
  totalNotes: number
  totalViews: number
  totalCollections: number
}
