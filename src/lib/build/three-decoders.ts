import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

/**
 * The decoders a compressed 3D model needs (Draco geometry, KTX2/Basis textures), served from this
 * storefront rather than Google's CDN, which is where three.js and model-viewer point by default.
 * A shopper's browser then only ever talks to the store. Meshopt needs no file: its decoder is
 * bundled into the viewer's own chunk.
 *
 * The files are three's own, copied out of node_modules at build time, under a path named by
 * three's version: `_app/immutable` is cached for a year, so a new three must mean a new path.
 * Nothing fetches them until a shopper opens a 3D view of a model that is compressed.
 */
const FILES = {
	draco: ['draco_decoder.wasm', 'draco_wasm_wrapper.js'],
	basis: ['basis_transcoder.wasm', 'basis_transcoder.js']
} as const
const SOURCE = { draco: 'examples/jsm/libs/draco/gltf', basis: 'examples/jsm/libs/basis' } as const

const require = createRequire(import.meta.url)

// three exports no `./package.json`: its root is found from its entry point instead.
function threeRoot(): { root: string; version: string } {
	let root = dirname(require.resolve('three'))
	while (!existsSync(join(root, 'package.json')) && dirname(root) !== root) root = dirname(root)
	return { root, version: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version }
}

/** Where the decoders sit under the site's root, e.g. `/_app/immutable/3d/three-0.183.2/`. */
export function decoderPath(version: string): string {
	return `/_app/immutable/3d/three-${version}/`
}

const TYPES: Record<string, string> = { '.wasm': 'application/wasm', '.js': 'text/javascript' }

export function threeDecoders(): Plugin {
	const { root, version } = threeRoot()
	const base = decoderPath(version)
	const files = Object.entries(FILES).flatMap(([dir, names]) =>
		names.map((name) => ({ url: `${base}${dir}/${name}`, path: join(root, SOURCE[dir as keyof typeof SOURCE], name) }))
	)
	let ssr = false
	return {
		name: 'three-decoders',
		config: () => ({ define: { __THREE_DECODERS__: JSON.stringify(base) } }),
		configResolved(config) {
			ssr = !!config.build.ssr
		},
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				const file = files.find((f) => f.url === req.url?.split('?')[0])
				if (!file) return next()
				res.setHeader('Content-Type', TYPES[file.url.slice(file.url.lastIndexOf('.'))] ?? 'application/octet-stream')
				res.end(readFileSync(file.path))
			})
		},
		generateBundle() {
			if (ssr) return
			for (const f of files) this.emitFile({ type: 'asset', fileName: f.url.slice(1), source: readFileSync(f.path) })
		}
	}
}
