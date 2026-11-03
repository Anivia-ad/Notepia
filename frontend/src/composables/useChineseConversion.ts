import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import OpenCC from 'opencc-js'
import type { ChineseMode } from '@/stores/uiPreferences'

const toTraditional = OpenCC.Converter({ from: 'cn', to: 'tw' })
const toSimplified = OpenCC.Converter({ from: 'tw', to: 'cn' })

const originalTexts = new WeakMap<Text, string>()
const originalAttributes = new WeakMap<Element, Map<string, string>>()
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
const convertibleAttributes = ['aria-label', 'content', 'placeholder', 'title']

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

function shouldSkipElement(element: Element) {
  const tagName = element.tagName

  return Boolean(
    ignoredTags.has(tagName) ||
    element.closest(
      [
        '[contenteditable="true"]',
        '[data-no-chinese-convert]',
        '.cm-editor',
        '.md-editor-footer',
        '.md-editor-input-wrapper',
        '.md-editor-toolbar',
      ].join(','),
    ) ||
    element.closest(Array.from(ignoredTags).join(',')),
  )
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

function convertElementAttributes(element: Element, mode: ChineseMode, refreshOriginal = false) {
  if (shouldSkipElement(element)) {
    return
  }

  convertibleAttributes.forEach((attribute) => {
    const value = element.getAttribute(attribute)

    if (!value?.trim()) {
      return
    }

    let attributes = originalAttributes.get(element)

    if (!attributes) {
      attributes = new Map<string, string>()
      originalAttributes.set(element, attributes)
    }

    if (refreshOriginal || !attributes.has(attribute)) {
      attributes.set(attribute, value)
    }

    const originalValue = attributes.get(attribute) ?? value
    const convertedValue = convertText(originalValue, mode)

    if (value !== convertedValue) {
      element.setAttribute(attribute, convertedValue)
    }
  })
}

function collectConvertibleNodes(root: Node) {
  const nodes: Text[] = []
  const elements: Element[] = []

  if (root.nodeType === Node.TEXT_NODE) {
    nodes.push(root as Text)
    return { elements, nodes }
  }

  if (root.nodeType === Node.ELEMENT_NODE) {
    elements.push(root as Element)
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)

  while (walker.nextNode()) {
    if (walker.currentNode.nodeType === Node.TEXT_NODE) {
      nodes.push(walker.currentNode as Text)
      continue
    }

    elements.push(walker.currentNode as Element)
  }

  return { elements, nodes }
}

function convertRoot(root: HTMLElement, mode: ChineseMode) {
  const { elements, nodes } = collectConvertibleNodes(root)

  nodes.forEach((node) => convertTextNode(node, mode))
  elements.forEach((element) => convertElementAttributes(element, mode))
}

function convertMutationRecords(records: MutationRecord[], mode: ChineseMode) {
  const addedNodes = new Set<Node>()
  const changedElements = new Set<Element>()
  const changedTextNodes = new Set<Text>()

  records.forEach((record) => {
    if (record.type === 'characterData' && record.target.nodeType === Node.TEXT_NODE) {
      changedTextNodes.add(record.target as Text)
      return
    }

    if (record.type === 'attributes' && record.target.nodeType === Node.ELEMENT_NODE) {
      changedElements.add(record.target as Element)
      return
    }

    record.addedNodes.forEach((node) => addedNodes.add(node))
  })

  addedNodes.forEach((node) => {
    const { elements, nodes } = collectConvertibleNodes(node)

    nodes.forEach((textNode) => convertTextNode(textNode, mode))
    elements.forEach((element) => convertElementAttributes(element, mode))
  })

  changedTextNodes.forEach((node) => convertTextNode(node, mode, true))
  changedElements.forEach((element) => convertElementAttributes(element, mode, true))
}

export function useChineseConversion(mode: Ref<ChineseMode>, rootSelector = '#app') {
  let observer: MutationObserver | undefined
  let pending = false
  let needsFullConversion = false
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
      attributes: true,
      attributeFilter: convertibleAttributes,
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

  function scheduleConversion(records: MutationRecord[] = [], forceFullConversion = false) {
    needsFullConversion = needsFullConversion || forceFullConversion
    pendingRecords.push(...records)

    if (pending) {
      return
    }

    pending = true
    window.requestAnimationFrame(() => {
      pending = false

      const shouldConvertRoot = needsFullConversion
      const recordsToConvert = pendingRecords
      pendingRecords = []
      needsFullConversion = false

      if (shouldConvertRoot || recordsToConvert.length === 0) {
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

      observer = new MutationObserver((records) => scheduleConversion(records))
      observe(root)
    })
  })

  watch(mode, () => scheduleConversion([], true))

  onBeforeUnmount(() => {
    observer?.disconnect()
  })

  return {
    applyConversion,
  }
}
