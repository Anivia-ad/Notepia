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

function createSubpackageOnlyChunkPlugin(srcDir: string): Plugin {
  const normalizedSrcDir = normalizeSlashes(srcDir).replace(/\/+$/, '')
  const subPackageRoots = readSubPackageRoots(srcDir)
  const multiSubpackageChunks = new Map<string, Set<string>>()

  function getSubPackageRoot(fileName: string): string | null {
    return subPackageRoots.find((root) => fileName.startsWith(`${root}/`)) ?? null
  }

  return {
    name: 'uniapp-relocate-subpackage-only-chunks',
    buildStart() {
      multiSubpackageChunks.clear()
    },
    outputOptions(outputOptions) {
      const originalManualChunks = outputOptions.manualChunks
      if (typeof originalManualChunks !== 'function' || subPackageRoots.length === 0) {
        return
      }

      outputOptions.manualChunks = (id, meta) => {
        const chunkName = originalManualChunks(id, meta)
        if (!chunkName) {
          return chunkName
        }

        if (
          chunkName === 'app' ||
          chunkName === 'main' ||
          chunkName.startsWith('common/') ||
          chunkName.startsWith('pages/') ||
          chunkName.startsWith('components/') ||
          subPackageRoots.some((root) => chunkName.startsWith(`${root}/`))
        ) {
          return chunkName
        }

        const cleanId = normalizeSlashes(id.split('?')[0] ?? '')
        if (!cleanId.startsWith(`${normalizedSrcDir}/`) || cleanId.includes('/node_modules/')) {
          return chunkName
        }

        const visited = new Set<string>()
        const queue: string[] = [id]
        const matchedSubPackages = new Set<string>()
        let usedByMainPackage = false

        while (queue.length > 0 && !usedByMainPackage) {
          const currentId = queue.shift()
          if (!currentId || visited.has(currentId)) {
            continue
          }
          visited.add(currentId)

          const modInfo = meta.getModuleInfo(currentId)
          if (!modInfo) {
            continue
          }

          const parents = [...modInfo.importers, ...modInfo.dynamicImporters]
          if (modInfo.isEntry && parents.length === 0) {
            usedByMainPackage = true
            break
          }

          for (const parentId of parents) {
            const cleanParent = normalizeSlashes(parentId.split('?')[0] ?? '')
            const matchedRoot = subPackageRoots.find((root) =>
              cleanParent.startsWith(`${normalizedSrcDir}/${root}/`),
            )
            if (matchedRoot) {
              matchedSubPackages.add(matchedRoot)
              continue
            }

            if (cleanParent.startsWith(`${normalizedSrcDir}/`)) {
              const relParent = cleanParent.slice(normalizedSrcDir.length + 1)
              if (
                relParent.startsWith('main.') ||
                relParent === 'App.vue' ||
                relParent.startsWith('pages/') ||
                relParent.startsWith('components/')
              ) {
                usedByMainPackage = true
                break
              }
            }

            if (!visited.has(parentId)) {
              queue.push(parentId)
            }
          }
        }

        if (!usedByMainPackage && matchedSubPackages.size === 1) {
          const soleSubPackage = matchedSubPackages.values().next().value
          if (soleSubPackage) {
            return `${soleSubPackage}/${chunkName}`
          }
        }

        if (
          !usedByMainPackage &&
          matchedSubPackages.size > 1 &&
          !chunkName.startsWith('stores/') &&
          !chunkName.startsWith('common/')
        ) {
          const fileName = `${chunkName}.js`
          const existing = multiSubpackageChunks.get(fileName) ?? new Set<string>()
          for (const root of matchedSubPackages) {
            existing.add(root)
          }
          multiSubpackageChunks.set(fileName, existing)
        }

        return chunkName
      }
    },
    generateBundle: {
      order: 'post',
      handler(_outputOptions, rawBundle) {
        if (multiSubpackageChunks.size === 0 || subPackageRoots.length === 0) {
          return
        }

        const bundle = rawBundle as Record<string, BundleEntryLike>
        const usedByMain = new Set<string>()
        const mainQueue: string[] = []

        for (const [fileName, entry] of Object.entries(bundle)) {
          if (
            entry.type !== 'chunk' ||
            typeof entry.code !== 'string' ||
            !fileName.endsWith('.js') ||
            getSubPackageRoot(fileName) !== null ||
            multiSubpackageChunks.has(fileName)
          ) {
            continue
          }
          RELATIVE_REQUIRE_RE.lastIndex = 0
          let match: RegExpExecArray | null
          while ((match = RELATIVE_REQUIRE_RE.exec(entry.code)) !== null) {
            const spec = match[2]
            if (!spec) {
              continue
            }
            const resolved = resolveBundleRequire(bundle, fileName, spec)
            if (resolved && !usedByMain.has(resolved)) {
              usedByMain.add(resolved)
              mainQueue.push(resolved)
            }
          }
        }

        while (mainQueue.length > 0) {
          const curFile = mainQueue.shift()
          if (!curFile) {
            continue
          }
          const curEntry = bundle[curFile]
          if (!curEntry || curEntry.type !== 'chunk' || typeof curEntry.code !== 'string') {
            continue
          }
          RELATIVE_REQUIRE_RE.lastIndex = 0
          let match: RegExpExecArray | null
          while ((match = RELATIVE_REQUIRE_RE.exec(curEntry.code)) !== null) {
            const spec = match[2]
            if (!spec) {
              continue
            }
            const resolved = resolveBundleRequire(bundle, curFile, spec)
            if (resolved && !usedByMain.has(resolved)) {
              usedByMain.add(resolved)
              mainQueue.push(resolved)
            }
          }
        }

        for (const usedFile of usedByMain) {
          multiSubpackageChunks.delete(usedFile)
        }
        if (multiSubpackageChunks.size === 0) {
          return
        }

        const targetSubPackages = new Map<string, Set<string>>()
        for (const candidateFile of multiSubpackageChunks.keys()) {
          targetSubPackages.set(candidateFile, new Set<string>())
        }

        for (const [fileName, entry] of Object.entries(bundle)) {
          const subRoot = getSubPackageRoot(fileName)
          if (!subRoot || entry.type !== 'chunk' || typeof entry.code !== 'string') {
            continue
          }
          RELATIVE_REQUIRE_RE.lastIndex = 0
          let match: RegExpExecArray | null
          while ((match = RELATIVE_REQUIRE_RE.exec(entry.code)) !== null) {
            const spec = match[2]
            if (!spec) {
              continue
            }
            const resolved = resolveBundleRequire(bundle, fileName, spec)
            if (resolved && targetSubPackages.has(resolved)) {
              targetSubPackages.get(resolved)?.add(subRoot)
            }
          }
        }

        let changed = true
        while (changed) {
          changed = false
          for (const [candidateFile, roots] of targetSubPackages.entries()) {
            if (roots.size === 0) {
              continue
            }
            const entry = bundle[candidateFile]
            if (!entry || entry.type !== 'chunk' || typeof entry.code !== 'string') {
              continue
            }
            RELATIVE_REQUIRE_RE.lastIndex = 0
            let match: RegExpExecArray | null
            while ((match = RELATIVE_REQUIRE_RE.exec(entry.code)) !== null) {
              const spec = match[2]
              if (!spec) {
                continue
              }
              const resolved = resolveBundleRequire(bundle, candidateFile, spec)
              const targetRoots = resolved ? targetSubPackages.get(resolved) : undefined
              if (!targetRoots) {
                continue
              }
              for (const root of roots) {
                if (!targetRoots.has(root)) {
                  targetRoots.add(root)
                  changed = true
                }
              }
            }
          }
        }

        const relocatable = new Set<string>()
        for (const [candidateFile, roots] of targetSubPackages.entries()) {
          const entry = bundle[candidateFile]
          if (roots.size > 0 && entry && entry.type === 'chunk' && typeof entry.code === 'string') {
            relocatable.add(candidateFile)
          }
        }
        if (relocatable.size === 0) {
          return
        }

        for (const sourceFile of relocatable) {
          const sourceEntry = bundle[sourceFile]
          const roots = targetSubPackages.get(sourceFile)
          if (!sourceEntry || typeof sourceEntry.code !== 'string' || !roots) {
            continue
          }
          const sourceCode = sourceEntry.code
          for (const subRoot of roots) {
            const destFile = `${subRoot}/${sourceFile}`
            if (Object.prototype.hasOwnProperty.call(bundle, destFile)) {
              throw new Error(
                `[uniapp-relocate-subpackage-only-chunks] 发现目标分包文件冲突: ${destFile}`,
              )
            }
            const rewrittenCode = sourceCode.replace(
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
            this.emitFile({
              type: 'asset',
              fileName: destFile,
              source: rewrittenCode,
            })
          }
        }

        for (const [fileName, entry] of Object.entries(bundle)) {
          const subRoot = getSubPackageRoot(fileName)
          if (!subRoot || entry.type !== 'chunk' || typeof entry.code !== 'string') {
            continue
          }
          entry.code = entry.code.replace(
            RELATIVE_REQUIRE_RE,
            (full, quote: string, spec: string) => {
              const resolved = resolveBundleRequire(bundle, fileName, spec)
              if (!resolved || !relocatable.has(resolved)) {
                return full
              }
              return `require(${quote}${toRelativeRequire(fileName, `${subRoot}/${resolved}`)}${quote})`
            },
          )
        }

        for (const sourceFile of relocatable) {
          delete bundle[sourceFile]
          delete bundle[`${sourceFile}.map`]
        }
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
