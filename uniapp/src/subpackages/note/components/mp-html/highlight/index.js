import prism from './prism.min.js'
import config from './config.js'
import Parser from '../parser.js'

const LANGUAGE_ALIASES = {
  ts: 'javascript',
  typescript: 'javascript',
  jsx: 'javascript',
  tsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'javascript',
  jsonc: 'javascript',
  java: 'clike',
  c: 'clike',
  cpp: 'clike',
  'c++': 'clike',
  cc: 'clike',
  h: 'clike',
  hpp: 'clike',
  cs: 'clike',
  csharp: 'clike',
  go: 'clike',
  golang: 'clike',
  rust: 'clike',
  rs: 'clike',
  kotlin: 'clike',
  kt: 'clike',
  swift: 'clike',
  dart: 'clike',
  php: 'clike',
  scala: 'clike',
  vue: 'markup',
  xhtml: 'markup',
  scss: 'css',
  sass: 'css',
  less: 'css',
}

for (const [alias, target] of Object.entries(LANGUAGE_ALIASES)) {
  if (!prism.languages[alias] && prism.languages[target]) {
    prism.languages[alias] = prism.languages[target]
  }
}

function Highlight(vm) {
  this.vm = vm
}

Highlight.prototype.onParse = function (node, vm) {
  if (node.name === 'pre') {
    if (vm.options.editable) {
      node.attrs.class = (node.attrs.class || '') + ' hl-pre'
      return
    }
    let i
    for (i = node.children.length; i--; ) {
      if (node.children[i].name === 'code') break
    }
    if (i === -1) return
    const code = node.children[i]
    let className = `${code.attrs.class || ''} ${node.attrs.class || ''}`
    i = className.indexOf('language-')
    if (i === -1) {
      i = className.indexOf('lang-')
      if (i === -1) {
        className = 'language-text'
        i = 9
      } else {
        i += 5
      }
    } else {
      i += 9
    }
    let j
    for (j = i; j < className.length; j++) {
      if (className[j] === ' ') break
    }
    const lang = className.substring(i, j).toLowerCase()
    if (code.children.length) {
      const text = this.vm.getText(code.children).replace(/&amp;/g, '&')
      if (!text) return
      if (node.c) {
        node.c = undefined
      }
      if (prism.languages[lang]) {
        const parserOptions = {
          tagStyle: this.vm.tagStyle,
          containerStyle: this.vm.containerStyle,
          selectable: this.vm.selectable,
          nodes: this.vm.nodes || [],
        }
        code.children = new Parser(parserOptions).parse(
          '<pre>' +
            prism.highlight(text, prism.languages[lang], lang).replace(/class="token /g, 'class="hl-') +
            '</pre>',
        )[0].children
      }
      node.attrs.class = 'hl-pre'
      code.attrs.class = 'hl-code'
      if (config.showLanguageName) {
        node.children.push({
          name: 'div',
          attrs: {
            class: 'hl-language',
            style: 'user-select:none',
          },
          children: [
            {
              type: 'text',
              text: lang,
            },
          ],
        })
      }
      if (config.copyByLongPress) {
        node.attrs.style = `${node.attrs.style || ''};user-select:none`
        node.attrs['data-content'] = text
        vm.expose()
      }
    }
  }
}

export default Highlight
