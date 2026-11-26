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

function createSubpackageOnlyChunkPlugin(srcDir: string): Plugin {
  const normalizedSrcDir = normalizeSlashes(srcDir).replace(/\/+$/, '')
  const subPackageRoots = readSubPackageRoots(srcDir)

  return {
    name: 'uniapp-relocate-subpackage-only-chunks',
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

        return chunkName
      }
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
