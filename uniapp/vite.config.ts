import fs from 'node:fs'
import path from 'node:path'
import uni from '@dcloudio/vite-plugin-uni'
import autoprefixer from 'autoprefixer'
import tailwindcss from 'tailwindcss'
import { defineConfig, type Plugin } from 'vite'
import { UnifiedViteWeappTailwindcssPlugin } from 'weapp-tailwindcss/vite'

function normalizeSlashes(value: string): string {
  return value.replace(/\\/g, '/')
}

function readSubPackageRoots(srcDir: string): string[] {
  const pagesJsonPath = path.resolve(srcDir, 'pages.json')
  if (!fs.existsSync(pagesJsonPath)) {
    return []
  }

  try {
    const raw: unknown = JSON.parse(fs.readFileSync(pagesJsonPath, 'utf-8'))
    if (typeof raw !== 'object' || raw === null) {
      return []
    }
    const candidate = raw as { subPackages?: unknown; subpackages?: unknown }
    const list = Array.isArray(candidate.subPackages)
      ? candidate.subPackages
      : Array.isArray(candidate.subpackages)
        ? candidate.subpackages
        : []

    return list
      .map((item) => {
        if (typeof item !== 'object' || item === null) {
          return ''
        }
        const root = (item as { root?: unknown }).root
        return typeof root === 'string'
          ? normalizeSlashes(root.trim()).replace(/^\/+|\/+$/g, '')
          : ''
      })
      .filter((root) => root.length > 0)
  } catch {
    return []
  }
}

const RELATIVE_REQUIRE_RE = /require\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/g

interface BundleEntryLike {
  type: string
  code?: string
}

function toRelativeRequire(fromFile: string, toFile: string): string {
  const rel = path.posix.relative(path.posix.dirname(fromFile), toFile)
  return rel.startsWith('.') ? rel : `./${rel}`
}

function resolveBundleRequire(
  bundle: Record<string, BundleEntryLike>,
  fromFile: string,
  spec: string,
): string | null {
  if (!spec.startsWith('.')) {
    return null
  }
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec))
  if (Object.prototype.hasOwnProperty.call(bundle, target)) {
    return target
  }
  if (!target.endsWith('.js') && Object.prototype.hasOwnProperty.call(bundle, `${target}.js`)) {
    return `${target}.js`
  }
  if (Object.prototype.hasOwnProperty.call(bundle, `${target}/index.js`)) {
    return `${target}/index.js`
  }
  return null
}

interface SubpackageRelocateState {
  normalizedSrcDir: string
  subPackageRoots: string[]
  multiSubpackageChunks: Map<string, Set<string>>
}

type BundleRecord = Record<string, BundleEntryLike>
type ManualChunksFn = (id: string, meta: { getModuleInfo: (id: string) => ModuleInfoLike | null }) => string | null | undefined

interface ModuleInfoLike {
  isEntry: boolean
  importers: readonly string[]
  dynamicImporters: readonly string[]
}

function getSubPackageRoot(subPackageRoots: readonly string[], fileName: string): string | null {
  return subPackageRoots.find((root) => fileName.startsWith(`${root}/`)) ?? null
}

function isReservedChunkName(chunkName: string, subPackageRoots: readonly string[]): boolean {
  return (
    chunkName === 'app' ||
    chunkName === 'main' ||
    chunkName.startsWith('common/') ||
    chunkName.startsWith('pages/') ||
    chunkName.startsWith('components/') ||
    subPackageRoots.some((root) => chunkName.startsWith(`${root}/`))
  )
}

function isMainPackageRelativePath(relParent: string): boolean {
  return (
    relParent.startsWith('main.') ||
    relParent === 'App.vue' ||
    relParent.startsWith('pages/') ||
    relParent.startsWith('components/')
  )
}

function classifyParentModule(
  parentId: string,
  normalizedSrcDir: string,
  subPackageRoots: readonly string[],
): { subRoot: string | null; isMain: boolean } {
  const cleanParent = normalizeSlashes(parentId.split('?')[0] ?? '')
  const matchedRoot = subPackageRoots.find((root) =>
    cleanParent.startsWith(`${normalizedSrcDir}/${root}/`),
  )
  if (matchedRoot) {
    return { subRoot: matchedRoot, isMain: false }
  }
  if (cleanParent.startsWith(`${normalizedSrcDir}/`)) {
    const relParent = cleanParent.slice(normalizedSrcDir.length + 1)
    if (isMainPackageRelativePath(relParent)) {
      return { subRoot: null, isMain: true }
    }
  }
  return { subRoot: null, isMain: false }
}

function enqueueReachableFromChunk(
  bundle: BundleRecord,
  fileName: string,
  code: string,
  usedByMain: Set<string>,
  queue: string[],
): void {
  for (const resolved of collectResolvedRequires(bundle, fileName, code)) {
    if (!usedByMain.has(resolved)) {
      usedByMain.add(resolved)
      queue.push(resolved)
    }
  }
}

function stepParentModules(
  parents: readonly string[],
  normalizedSrcDir: string,
  subPackageRoots: readonly string[],
  matchedSubPackages: Set<string>,
  visited: Set<string>,
  queue: string[],
): boolean {
  for (const parentId of parents) {
    const classified = classifyParentModule(parentId, normalizedSrcDir, subPackageRoots)
    if (classified.isMain) {
      return true
    }
    if (classified.subRoot) {
      matchedSubPackages.add(classified.subRoot)
    } else if (!visited.has(parentId)) {
      queue.push(parentId)
    }
  }
  return false
}

function traceModuleSubpackages(
  id: string,
  getModuleInfo: (modId: string) => ModuleInfoLike | null,
  normalizedSrcDir: string,
  subPackageRoots: readonly string[],
): { usedByMainPackage: boolean; matchedSubPackages: Set<string> } {
  const visited = new Set<string>()
  const queue: string[] = [id]
  const matchedSubPackages = new Set<string>()

  while (queue.length > 0) {
    const currentId = queue.shift()
    const modInfo = currentId && !visited.has(currentId) ? getModuleInfo(currentId) : null
    if (!currentId || !modInfo) {
      continue
    }
    visited.add(currentId)

    const parents = [...modInfo.importers, ...modInfo.dynamicImporters]
    if (modInfo.isEntry && parents.length === 0) {
      return { usedByMainPackage: true, matchedSubPackages }
    }
    if (
      stepParentModules(
        parents,
        normalizedSrcDir,
        subPackageRoots,
        matchedSubPackages,
        visited,
        queue,
      )
    ) {
      return { usedByMainPackage: true, matchedSubPackages }
    }
  }

  return { usedByMainPackage: false, matchedSubPackages }
}

function recordMultiSubpackageCandidate(
  multiSubpackageChunks: Map<string, Set<string>>,
  chunkName: string,
  matchedSubPackages: Set<string>,
): void {
  const fileName = `${chunkName}.js`
  const existing = multiSubpackageChunks.get(fileName) ?? new Set<string>()
  for (const root of matchedSubPackages) {
    existing.add(root)
  }
  multiSubpackageChunks.set(fileName, existing)
}

function shouldRelocateSourceChunk(
  id: string,
  chunkName: string | null | undefined,
  state: SubpackageRelocateState,
): chunkName is string {
  if (!chunkName || isReservedChunkName(chunkName, state.subPackageRoots)) {
    return false
  }
  const cleanId = normalizeSlashes(id.split('?')[0] ?? '')
  return cleanId.startsWith(`${state.normalizedSrcDir}/`) && !cleanId.includes('/node_modules/')
}

function resolveRelocatedChunkName(
  id: string,
  meta: { getModuleInfo: (modId: string) => ModuleInfoLike | null },
  originalManualChunks: ManualChunksFn,
  state: SubpackageRelocateState,
): string | null | undefined {
  const chunkName = originalManualChunks(id, meta)
  if (!shouldRelocateSourceChunk(id, chunkName, state)) {
    return chunkName
  }

  const { usedByMainPackage, matchedSubPackages } = traceModuleSubpackages(
    id,
    meta.getModuleInfo,
    state.normalizedSrcDir,
    state.subPackageRoots,
  )
  if (usedByMainPackage) {
    return chunkName
  }
  if (matchedSubPackages.size === 1) {
    const soleSubPackage = matchedSubPackages.values().next().value
    return soleSubPackage ? `${soleSubPackage}/${chunkName}` : chunkName
  }
  if (matchedSubPackages.size > 1 && !chunkName.startsWith('stores/')) {
    recordMultiSubpackageCandidate(state.multiSubpackageChunks, chunkName, matchedSubPackages)
  }
  return chunkName
}

function collectResolvedRequires(bundle: BundleRecord, fromFile: string, code: string): string[] {
  const resolvedList: string[] = []
  RELATIVE_REQUIRE_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = RELATIVE_REQUIRE_RE.exec(code)) !== null) {
    const spec = match[2]
    const resolved = spec ? resolveBundleRequire(bundle, fromFile, spec) : null
    if (resolved) {
      resolvedList.push(resolved)
    }
  }
  return resolvedList
}

function isMainEntrySeedChunk(
  fileName: string,
  entry: BundleEntryLike,
  subPackageRoots: readonly string[],
  multiSubpackageChunks: Map<string, Set<string>>,
): boolean {
  return (
    entry.type === 'chunk' &&
    typeof entry.code === 'string' &&
    fileName.endsWith('.js') &&
    getSubPackageRoot(subPackageRoots, fileName) === null &&
    !multiSubpackageChunks.has(fileName)
  )
}

function collectMainPackageReachableFiles(
  bundle: BundleRecord,
  subPackageRoots: readonly string[],
  multiSubpackageChunks: Map<string, Set<string>>,
): Set<string> {
  const usedByMain = new Set<string>()
  const queue: string[] = []

  for (const [fileName, entry] of Object.entries(bundle)) {
    if (
      isMainEntrySeedChunk(fileName, entry, subPackageRoots, multiSubpackageChunks) &&
      typeof entry.code === 'string'
    ) {
      enqueueReachableFromChunk(bundle, fileName, entry.code, usedByMain, queue)
    }
  }

  while (queue.length > 0) {
    const curFile = queue.shift()
    const curEntry = curFile ? bundle[curFile] : undefined
    if (curFile && curEntry?.type === 'chunk' && typeof curEntry.code === 'string') {
      enqueueReachableFromChunk(bundle, curFile, curEntry.code, usedByMain, queue)
    }
  }
  return usedByMain
}

function collectDirectSubPackageTargets(
  bundle: BundleRecord,
  subPackageRoots: readonly string[],
  multiSubpackageChunks: Map<string, Set<string>>,
): Map<string, Set<string>> {
  const targetSubPackages = new Map<string, Set<string>>()
  for (const candidateFile of multiSubpackageChunks.keys()) {
    targetSubPackages.set(candidateFile, new Set<string>())
  }

  for (const [fileName, entry] of Object.entries(bundle)) {
    const subRoot = getSubPackageRoot(subPackageRoots, fileName)
    if (!subRoot || entry.type !== 'chunk' || typeof entry.code !== 'string') {
      continue
    }
    for (const resolved of collectResolvedRequires(bundle, fileName, entry.code)) {
      targetSubPackages.get(resolved)?.add(subRoot)
    }
  }
  return targetSubPackages
}

function mergeTargetRoots(
  roots: Set<string>,
  targetRoots: Set<string> | undefined,
): boolean {
  if (!targetRoots) {
    return false
  }
  let updated = false
  for (const root of roots) {
    if (!targetRoots.has(root)) {
      targetRoots.add(root)
      updated = true
    }
  }
  return updated
}

function propagateTransitiveSubPackageTargets(
  bundle: BundleRecord,
  targetSubPackages: Map<string, Set<string>>,
): void {
  let changed = true
  while (changed) {
    changed = false
    for (const [candidateFile, roots] of targetSubPackages.entries()) {
      const entry = bundle[candidateFile]
      if (roots.size === 0 || !entry || entry.type !== 'chunk' || typeof entry.code !== 'string') {
        continue
      }
      for (const resolved of collectResolvedRequires(bundle, candidateFile, entry.code)) {
        if (mergeTargetRoots(roots, targetSubPackages.get(resolved))) {
          changed = true
        }
      }
    }
  }
}

function collectRelocatableFiles(
  bundle: BundleRecord,
  targetSubPackages: Map<string, Set<string>>,
): Set<string> {
  const relocatable = new Set<string>()
  for (const [candidateFile, roots] of targetSubPackages.entries()) {
    const entry = bundle[candidateFile]
    if (roots.size > 0 && entry && entry.type === 'chunk' && typeof entry.code === 'string') {
      relocatable.add(candidateFile)
    }
  }
  return relocatable
}

function emitRelocatedSubpackageAssets(
  emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void,
  bundle: BundleRecord,
  relocatable: Set<string>,
  targetSubPackages: Map<string, Set<string>>,
): void {
  for (const sourceFile of relocatable) {
    const sourceEntry = bundle[sourceFile]
    const roots = targetSubPackages.get(sourceFile)
    if (!sourceEntry || typeof sourceEntry.code !== 'string' || !roots) {
      continue
    }
    for (const subRoot of roots) {
      const destFile = `${subRoot}/${sourceFile}`
      if (Object.prototype.hasOwnProperty.call(bundle, destFile)) {
        throw new Error(`[uniapp-relocate-subpackage-only-chunks] 发现目标分包文件冲突: ${destFile}`)
      }
      const rewrittenCode = sourceEntry.code.replace(
        RELATIVE_REQUIRE_RE,
        (full, quote: string, spec: string) => {
          const resolved = resolveBundleRequire(bundle, sourceFile, spec)
          if (!resolved) {
            return full
          }
          const finalTarget = relocatable.has(resolved) ? `${subRoot}/${resolved}` : resolved
          return `require(${quote}${toRelativeRequire(destFile, finalTarget)}${quote})`
        },
      )
      emitFile({ type: 'asset', fileName: destFile, source: rewrittenCode })
    }
  }
}

function rewriteSubpackageEntryRequires(
  bundle: BundleRecord,
  subPackageRoots: readonly string[],
  relocatable: Set<string>,
): void {
  for (const [fileName, entry] of Object.entries(bundle)) {
    const subRoot = getSubPackageRoot(subPackageRoots, fileName)
    if (!subRoot || entry.type !== 'chunk' || typeof entry.code !== 'string') {
      continue
    }
    entry.code = entry.code.replace(RELATIVE_REQUIRE_RE, (full, quote: string, spec: string) => {
      const resolved = resolveBundleRequire(bundle, fileName, spec)
      if (!resolved || !relocatable.has(resolved)) {
        return full
      }
      return `require(${quote}${toRelativeRequire(fileName, `${subRoot}/${resolved}`)}${quote})`
    })
  }
}

function relocateMultiSubpackageBundleChunks(
  emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void,
  rawBundle: unknown,
  state: SubpackageRelocateState,
): void {
  if (state.multiSubpackageChunks.size === 0 || state.subPackageRoots.length === 0) {
    return
  }

  const bundle = rawBundle as BundleRecord
  for (const usedFile of collectMainPackageReachableFiles(
    bundle,
    state.subPackageRoots,
    state.multiSubpackageChunks,
  )) {
    state.multiSubpackageChunks.delete(usedFile)
  }
  if (state.multiSubpackageChunks.size === 0) {
    return
  }

  const targetSubPackages = collectDirectSubPackageTargets(
    bundle,
    state.subPackageRoots,
    state.multiSubpackageChunks,
  )
  propagateTransitiveSubPackageTargets(bundle, targetSubPackages)

  const relocatable = collectRelocatableFiles(bundle, targetSubPackages)
  if (relocatable.size === 0) {
    return
  }

  emitRelocatedSubpackageAssets(emitFile, bundle, relocatable, targetSubPackages)
  rewriteSubpackageEntryRequires(bundle, state.subPackageRoots, relocatable)

  for (const sourceFile of relocatable) {
    delete bundle[sourceFile]
    delete bundle[`${sourceFile}.map`]
  }
}

function createSubpackageOnlyChunkPlugin(srcDir: string): Plugin {
  const state: SubpackageRelocateState = {
    normalizedSrcDir: normalizeSlashes(srcDir).replace(/\/+$/, ''),
    subPackageRoots: readSubPackageRoots(srcDir),
    multiSubpackageChunks: new Map<string, Set<string>>(),
  }

  return {
    name: 'uniapp-relocate-subpackage-only-chunks',
    buildStart() {
      state.multiSubpackageChunks.clear()
    },
    outputOptions(outputOptions) {
      const originalManualChunks = outputOptions.manualChunks
      if (typeof originalManualChunks !== 'function' || state.subPackageRoots.length === 0) {
        return
      }
      outputOptions.manualChunks = (id, meta) =>
        resolveRelocatedChunkName(id, meta, originalManualChunks as ManualChunksFn, state)
    },
    generateBundle: {
      order: 'post',
      handler(_outputOptions, rawBundle) {
        relocateMultiSubpackageBundleChunks(this.emitFile.bind(this), rawBundle, state)
      },
    },
  }
}

export default defineConfig(() => {
  const platform = process.env.UNI_PLATFORM ?? ''
  const isH5OrApp = ['h5', 'app', 'app-plus'].includes(platform)
  const isH5 = platform === 'h5'
  const isMpWeixin = platform === 'mp-weixin'
  const srcDir = path.resolve(__dirname, 'src')

  return {
    css: {
      postcss: {
        plugins: [
          tailwindcss({
            config: path.resolve(__dirname, 'tailwind.config.ts'),
          }),
          autoprefixer(),
        ],
      },
    },
    plugins: [
      uni(),
      ...(isMpWeixin ? [createSubpackageOnlyChunkPlugin(srcDir)] : []),
      UnifiedViteWeappTailwindcssPlugin({
        disabled: isH5OrApp,
        rem2rpx: true,
      }),
    ],
    ...(isH5
      ? {
          server: {
            proxy: {
              '/api': {
                target: 'http://localhost:8080',
                changeOrigin: true,
              },
            },
          },
        }
      : {}),
  }
})
