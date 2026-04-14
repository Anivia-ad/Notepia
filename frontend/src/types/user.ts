export interface LoginRequest {
  username: string
  password: string
}

export interface LoginUser {
  token: string
  userId: number
  username: string
  role: number
  avatar?: string | null
}
