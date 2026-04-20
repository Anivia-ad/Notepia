export interface LoginRequest {
  username: string
  password: string
}

export interface RegisterRequest {
  username: string
  email: string
  password: string
}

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
