import { marked } from './marked.min.js'

let index = 0
const FENCE_OPEN_PATTERN = /^ {0,3}(`{3,}|~{3,})(.*)$/
const FENCE_CLOSE_PATTERN = /^ {0,3}(`{3,}|~{3,})[ \t]*$/
const CHINESE_BOLD_PATTERN = /\*\*([^*\r\n]+)\*\*([，。！？；：])/g

function transformLineOutsideInlineCode(line) {
  let result = ''
  let i = 0

  while (i < line.length) {
    const tickStart = line.indexOf('`', i)
    if (tickStart === -1) {
      result += line.slice(i).replace(CHINESE_BOLD_PATTERN, '**$1**&#8203;$2')
      break
    }

    if (tickStart > i) {
      result += line.slice(i, tickStart).replace(CHINESE_BOLD_PATTERN, '**$1**&#8203;$2')
    }

    let tickEnd = tickStart
    while (tickEnd < line.length && line[tickEnd] === '`') {
      tickEnd++
    }
    const tickCount = tickEnd - tickStart
    const closingMarker = '`'.repeat(tickCount)

    let searchFrom = tickEnd
    let closePos = -1
    while (searchFrom < line.length) {
      const candidate = line.indexOf(closingMarker, searchFrom)
      if (candidate === -1) {
        break
      }
      const afterEnd = candidate + tickCount
      if (line[candidate - 1] !== '`' && line[afterEnd] !== '`') {
        closePos = afterEnd
        break
      }
      searchFrom = candidate + 1
    }

    if (closePos === -1) {
      result += line.slice(tickStart, tickEnd)
      i = tickEnd
    } else {
      result += line.slice(tickStart, closePos)
      i = closePos
    }
  }

  return result
}

export function insertChineseBoldBoundary(content) {
  const lines = content.split('\n')
  const output = []
  let activeFence = null

  for (const line of lines) {
    if (activeFence) {
      const closeMatch = FENCE_CLOSE_PATTERN.exec(line)
      const closeMarker = closeMatch?.[1] ?? ''
      if (closeMarker.length >= activeFence.length && closeMarker[0] === activeFence.char) {
        activeFence = null
      }
      output.push(line)
      continue
    }

    const openMatch = FENCE_OPEN_PATTERN.exec(line)
    if (openMatch) {
      const marker = openMatch[1]
      const info = openMatch[2] ?? ''
      const fenceChar = marker[0]
      if (!(fenceChar === '`' && info.includes('`'))) {
        activeFence = { char: fenceChar, length: marker.length }
        output.push(line)
        continue
      }
    }

    output.push(transformLineOutsideInlineCode(line))
  }

  return output.join('\n')
}

function Markdown(vm) {
  this.vm = vm
  vm._ids = {}
}

Markdown.prototype.onUpdate = function (content) {
  if (this.vm.markdown) {
    // 解决中文标点符号后粗体失效的问题，跳过代码围栏与行内反引号
    const normalized = insertChineseBoldBoundary(content)
    return marked(normalized)
  }
}

Markdown.prototype.onParse = function (node, vm) {
  if (vm.options.markdown) {
    if (vm.options.useAnchor && node.attrs && /[\u4e00-\u9fa5]/.test(node.attrs.id)) {
      const id = 't' + index++
      this.vm._ids[node.attrs.id] = id
      node.attrs.id = id
    }
    if (
      node.name === 'p' ||
      node.name === 'table' ||
      node.name === 'tr' ||
      node.name === 'th' ||
      node.name === 'td' ||
      node.name === 'blockquote' ||
      node.name === 'pre' ||
      node.name === 'code'
    ) {
      node.attrs.class = `md-${node.name} ${node.attrs.class || ''}`.trim()
    }
  }
}

export default Markdown
