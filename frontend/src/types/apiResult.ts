export interface ApiResult<T> {
  code: number
  errorCode?: string
  message: string
  data: T
}
