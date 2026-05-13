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

function convertTextNode(node: Text, mode: ChineseMode, refreshOriginal = false) {
  if (shouldSkipTextNode(node)) {
    return
  }

  if (refreshOriginal || !originalTexts.has(node)) {
    originalTexts.set(node, node.data)
  }

  const originalText = originalTexts.get(node) ?? node.data
  const convertedText = convertText(originalText, mode)

  if (node.data !== convertedText) {
    node.data = convertedText
  }
}

function collectTextNodes(root: Node) {
  const nodes: Text[] = []

  if (root.nodeType === Node.TEXT_NODE) {
    nodes.push(root as Text)
    return nodes
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)

  while (walker.nextNode()) {
    nodes.push(walker.currentNode as Text)
  }

  return nodes
}

function convertRoot(root: HTMLElement, mode: ChineseMode) {
  collectTextNodes(root).forEach((node) => convertTextNode(node, mode))
}

function convertMutationRecords(records: MutationRecord[], mode: ChineseMode) {
  const addedNodes = new Set<Node>()
  const changedTextNodes = new Set<Text>()

  records.forEach((record) => {
    if (record.type === 'characterData' && record.target.nodeType === Node.TEXT_NODE) {
      changedTextNodes.add(record.target as Text)
      return
    }

    record.addedNodes.forEach((node) => addedNodes.add(node))
  })

  addedNodes.forEach((node) => {
    collectTextNodes(node).forEach((textNode) => convertTextNode(textNode, mode))
  })

  changedTextNodes.forEach((node) => convertTextNode(node, mode, true))
}

export function useChineseConversion(mode: Ref<ChineseMode>, rootSelector = '#app') {
  let observer: MutationObserver | undefined
  let pending = false
  let pendingRecords: MutationRecord[] = []

  function getRoot() {
    if (typeof document === 'undefined') {
      return null
    }

    return document.querySelector<HTMLElement>(rootSelector)
  }

  function observe(root: HTMLElement) {
    observer?.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    })
  }

  function applyWithoutObserving(callback: () => void) {
    const root = getRoot()

    if (!root) {
      return
    }

    observer?.disconnect()
    callback()
    observe(root)
  }

  function applyConversion() {
    const root = getRoot()

    if (!root) {
      return
    }

    applyWithoutObserving(() => convertRoot(root, mode.value))
  }

  function scheduleConversion(records: MutationRecord[] = []) {
    pendingRecords.push(...records)

    if (pending) {
      return
    }

    pending = true
    window.requestAnimationFrame(() => {
      pending = false

      const recordsToConvert = pendingRecords
      pendingRecords = []

      if (recordsToConvert.length === 0) {
        applyConversion()
        return
      }

      applyWithoutObserving(() => convertMutationRecords(recordsToConvert, mode.value))
    })
  }

  onMounted(() => {
    void nextTick(() => {
      applyConversion()

      const root = getRoot()

      if (!root) {
        return
      }

      observer = new MutationObserver(scheduleConversion)
      observe(root)
    })
  })

  watch(mode, () => scheduleConversion())

  onBeforeUnmount(() => {
    observer?.disconnect()
  })

  return {
    applyConversion,
  }
}
