/**
 * extractErrorMessage 单元测试（vitest）
 *
 * 覆盖 Story 7.3 AC#5 的 5 条分支优先级：
 * 1. response.data.message 非空 → 直接返回后端 message
 * 2. ECONNABORTED → "请求超时，请稍后重试"
 * 3. message 含 Network Error → "网络异常，请检查连接后重试"
 * 4. status 命中 504 → "网关超时，请稍后重试"
 * 5. 兜底 → "请求失败，请稍后重试"
 */
import { test, expect } from 'vitest'
import { extractErrorMessage } from '../request'

test('extractErrorMessage: backend message wins over all fallbacks', () => {
  const error = {
    code: 'ECONNABORTED',
    message: 'Network Error',
    response: { status: 504, data: { message: '业务校验失败：标题不能为空' } },
  }
  expect(extractErrorMessage(error)).toBe('业务校验失败：标题不能为空')
})

test('extractErrorMessage: ECONNABORTED maps to timeout copy', () => {
  const error = { code: 'ECONNABORTED', message: 'timeout of 5000ms exceeded' }
  expect(extractErrorMessage(error)).toBe('请求超时，请稍后重试')
})

test('extractErrorMessage: Network Error maps to network copy', () => {
  const error = { message: 'Network Error' }
  expect(extractErrorMessage(error)).toBe('网络异常，请检查连接后重试')
})

test('extractErrorMessage: 504 maps to gateway-timeout copy', () => {
  const error = { response: { status: 504, data: {} } }
  expect(extractErrorMessage(error)).toBe('网关超时，请稍后重试')
})

test('extractErrorMessage: 500 falls through to default (does not shadow backend)', () => {
  // AC#5 明确：500 不进入 status 兜底分支，避免覆盖后端业务异常 message。
  // 当 response.data.message 缺失时，应走到最终兜底文案。
  const error = { response: { status: 500, data: {} } }
  expect(extractErrorMessage(error)).toBe('请求失败，请稍后重试')
})

test('extractErrorMessage: unknown shape falls through to default', () => {
  expect(extractErrorMessage(null)).toBe('请求失败，请稍后重试')
  expect(extractErrorMessage(undefined)).toBe('请求失败，请稍后重试')
  expect(extractErrorMessage('plain string')).toBe('请求失败，请稍后重试')
})

test('extractErorMessage: 503 maps to service-unavailable copy', () => {
  const error = { response: { status: 503, data: {} } }
  expect(extractErrorMessage(error)).toBe('服务暂时不可用，请稍后重试')
})
