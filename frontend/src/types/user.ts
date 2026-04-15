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
