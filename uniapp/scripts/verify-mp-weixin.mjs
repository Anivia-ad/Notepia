import fs from 'node:fs'
import path from 'node:path'

const distDir = path.resolve(process.cwd(), 'dist/build/mp-weixin')

const discoveryFiles = [
  'pages/courses/index.wxml',
  'pages/notes/index.wxml',
  'components/AppEmptyState.wxml',
  'components/CourseCard.wxml',
  'components/CourseDeptFilterBar.wxml',
  'components/CoursePickerDrawer.wxml',
  'components/NoteCard.wxml',
  'components/NoteSortSegmented.wxml',
]

const requiredOutputs = [
  'project.config.json',
  'pages/courses/index.js',
  'pages/notes/index.js',
  'pages/mine/index.js',
  'pages/mine/index.wxml',
  'subpackages/auth/login.wxml',
  'subpackages/note/detail.wxml',
  'subpackages/note/editor.wxml',
  'subpackages/user/profile-edit.wxml',
  'subpackages/user/security.wxml',
  'subpackages/user/stats.wxml',
  'subpackages/user/about.wxml',
  ...discoveryFiles,
]

const errors = []

for (const rel of requiredOutputs) {
  const abs = path.join(distDir, rel)
  if (!fs.existsSync(abs)) {
    errors.push(`Missing compiled mp-weixin artifact: ${rel}`)
  }
}

const projectConfigPath = path.join(distDir, 'project.config.json')
if (fs.existsSync(projectConfigPath)) {
  const projectConfig = JSON.parse(fs.readFileSync(projectConfigPath, 'utf-8'))
  if (projectConfig?.setting?.compileHotReLoad !== false) {
    errors.push(
      `project.config.json setting.compileHotReLoad must be false, got ${String(projectConfig?.setting?.compileHotReLoad)}`,
    )
  }
}

function hasBlockInsideText(wxml) {
  const tagRe = /<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?(\/?)>/g
  let textDepth = 0
  let match
  while ((match = tagRe.exec(wxml)) !== null) {
    const full = match[0]
    const tag = match[1].toLowerCase()
    const isClosing = full.startsWith('</')
    const isSelfClosing = match[2] === '/'

    if (tag === 'text') {
      if (isClosing) {
        textDepth = Math.max(0, textDepth - 1)
      } else if (!isSelfClosing) {
        textDepth += 1
      }
      continue
    }

    if (tag === 'block' && !isClosing && textDepth > 0) {
      return true
    }
  }
  return false
}

function collectWxmlFiles(dir) {
  if (!fs.existsSync(dir)) return []
  const result = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      result.push(...collectWxmlFiles(full))
    } else if (entry.isFile() && entry.name.endsWith('.wxml')) {
      result.push(full)
    }
  }
  return result
}

const allWxmlFiles = [
  ...collectWxmlFiles(path.join(distDir, 'pages')),
  ...collectWxmlFiles(path.join(distDir, 'components')),
  ...collectWxmlFiles(path.join(distDir, 'subpackages')),
].filter((filePath) => {
  const rel = path.relative(distDir, filePath).replace(/\\/g, '/')
  return !rel.includes('/mp-html/')
})

for (const filePath of allWxmlFiles) {
  const rel = path.relative(distDir, filePath).replace(/\\/g, '/')
  const content = fs.readFileSync(filePath, 'utf-8')
  if (/<scroll-view\b[^>]*catchtouchmove=/i.test(content)) {
    errors.push(`${rel}: catchtouchmove on <scroll-view> breaks scrolling on WeChat Mini Program`)
  }
  if (hasBlockInsideText(content)) {
    errors.push(`${rel}: forbidden <block> nested inside <text>`)
  }
  if (/class="[^"]*\{\{\s*\[/.test(content)) {
    errors.push(`${rel}: invalid WXML array literal binding inside class="{{[...]}}"`)
  }
}

const noteCardWxmlPath = path.join(distDir, 'components/NoteCard.wxml')
if (fs.existsSync(noteCardWxmlPath)) {
  const noteCardWxml = fs.readFileSync(noteCardWxmlPath, 'utf-8')
  if (/gap-x-3[^>]*><text\s+wx:for=/i.test(noteCardWxml)) {
    errors.push('components/NoteCard.wxml: authorSegments wx:for must be wrapped inside an inline element')
  }
}

if (errors.length > 0) {
  console.error('mp-weixin post-build verification FAILED:\n' + errors.map((e) => ` - ${e}`).join('\n'))
  process.exit(1)
}

console.log(
  `mp-weixin post-build verification PASSED (${allWxmlFiles.length} WXML files across pages/components/subpackages verified).`,
)
