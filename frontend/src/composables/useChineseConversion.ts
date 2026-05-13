import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import OpenCC from 'opencc-js'
import type { ChineseMode } from '@/stores/uiPreferences'

const toTraditional = OpenCC.Converter({ from: 'cn', to: 'tw' })
const toSimplified = OpenCC.Converter({ from: 'tw', to: 'cn' })

const originalTexts = new WeakMap<Text, string>()
const ignoredTags = new Set([
  'INPUT',
  'KBD',
  'OPTION',
  'SCRIPT',
  'SELECT',
  'STYLE',
  'SVG',
  'TEXTAREA',
])

function shouldSkipTextNode(node: Text) {
  const parent = node.parentElement

  if (!parent || !node.data.trim()) {
    return true
  }

  const isMarkdownPreview = Boolean(parent.closest('.md-editor-preview'))

  return Boolean(
    parent.closest(
      [
        '[contenteditable="true"]',
        '[data-no-chinese-convert]',
        '.cm-editor',
        '.md-editor-footer',
        '.md-editor-input-wrapper',
        '.md-editor-toolbar',
      ].join(','),
    ) ||
      parent.closest(Array.from(ignoredTags).join(',')) ||
      (!isMarkdownPreview && parent.closest('code,pre')),
  )
}

function convertText(text: string, mode: ChineseMode) {
  return mode === 'traditional' ? toTraditional(text) : toSimplified(text)
}

function convertTextNode(node: Text, mode: ChineseMode) {
  if (shouldSkipTextNode(node)) {
    return
  }

  if (!originalTexts.has(node)) {
    originalTexts.set(node, node.data)
  }

  const originalText = originalTexts.get(node) ?? node.data
  const convertedText = convertText(originalText, mode)

  if (node.data !== convertedText) {
    node.data = convertedText
  }
}

function convertRoot(root: HTMLElement, mode: ChineseMode) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []

  while (walker.nextNode()) {
    nodes.push(walker.currentNode as Text)
  }

  nodes.forEach((node) => convertTextNode(node, mode))
}

export function useChineseConversion(mode: Ref<ChineseMode>, rootSelector = '#app') {
  let observer: MutationObserver | undefined
  let pending = false

  function applyConversion() {
    if (typeof document === 'undefined') {
      return
    }

    const root = document.querySelector<HTMLElement>(rootSelector)

    if (!root) {
      return
    }

    convertRoot(root, mode.value)
  }

  function scheduleConversion() {
    if (pending) {
      return
    }

    pending = true
    window.requestAnimationFrame(() => {
      pending = false
      applyConversion()
    })
  }

  onMounted(() => {
    void nextTick(() => {
      applyConversion()

      const root = document.querySelector<HTMLElement>(rootSelector)

      if (!root) {
        return
      }

      observer = new MutationObserver(scheduleConversion)
      observer.observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
      })
    })
  })

  watch(mode, scheduleConversion)

  onBeforeUnmount(() => {
    observer?.disconnect()
  })

  return {
    applyConversion,
  }
}
