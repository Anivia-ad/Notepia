import { expect, test } from 'vitest'
import { formatCompactNumber, formatDisplayDate } from '../format'

test('formatCompactNumber: 万级数字保留一位小数', () => {
  expect(formatCompactNumber(12345)).toBe('1.2万')
})

test('formatCompactNumber: 临界 10000 显示 1.0万', () => {
  expect(formatCompactNumber(10000)).toBe('1.0万')
})

test('formatCompactNumber: 千级数值保留一位小数', () => {
  expect(formatCompactNumber(1234)).toBe('1.2k')
})

test('formatCompactNumber: 临界 1000 显示 1.0k', () => {
  expect(formatCompactNumber(1000)).toBe('1.0k')
})

test('formatCompactNumber: 小于 1000 显示原数值', () => {
  expect(formatCompactNumber(999)).toBe('999')
})

test('formatCompactNumber: 9999 走 k分支会被舍入到 10.0k', () => {
  expect(formatCompactNumber(9999)).toBe('10.0k')
})

// ────────── formatDisplayDate ──────────────

test('formatDisplayDate: null默认fallback', () => {
  expect(formatDisplayDate(null)).toBe('时间未知')
})

test('formatDisplayDate: undefined默认fallback', () => {
  expect(formatDisplayDate(undefined)).toBe('时间未知')
})

test('formatDisplayDate: 空字符串默认fallback', () => {
  expect(formatDisplayDate('')).toBe('时间未知')
})

test('formatDisplayDate: 自定义fallback生效', () => {
  expect(formatDisplayDate(null, '未知')).toBe('未知')
})

test('formatDisplayDate: 非法日期格式', () => {
  expect(formatDisplayDate('invalid-date')).toBe('时间未知')
})

test('formatDisplayDate: Date 对象格式化为年月日', () => {
  const date = new Date(2026, 4, 31) // 注意：月份从0开始，4代表5月

  // zh-CN 格式典型输出 "2026/05/31"，但 ICU 版本可能有细节差异
  // 用 regex 同时验证 "包含年月日" 和 "不是 fallback"
  // 允许 5,也允许 05
  expect(formatDisplayDate(date)).toMatch(/2026.*0?5.*31/)
})

test('formatDisplayDate:  ISO 字符串带时区也能解析', () => {
  // 显式带 +08:00 时区，确保在中国时区是 5 月 31 日
  expect(formatDisplayDate('2026-05-31T12:00:00+08:00')).toMatch(/2026.*05.*31/)
})
