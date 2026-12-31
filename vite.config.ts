import { createRequire } from 'node:module'
import fs from 'node:fs'
import { sveltekit } from '@sveltejs/kit/vite'
import { type Plugin, defineConfig, loadEnv } from 'vite'
import { noIpLookup } from './src/lib/build/no-ip-lookup'
import { threeDecoders } from './src/lib/build/three-decoders'

const require = createRequire(import.meta.url)

// The themes of their own (theme.json `kind: 'store'` or `'legacy'`), whose parts import core components.
const STORE_THEMES = new Set(
	fs
		.readdirSync('src/themes', { withFileTypes: true })
		.filter((d) => d.isDirectory() && fs.existsSync(`src/themes/${d.name}/theme.json`))
		.filter((d) => JSON.parse(fs.readFileSync(`src/themes/${d.name}/theme.json`, 'utf8')).kind !== 'layout')
		.map((d) => d.name)
)

/**
 * A theme of its own loads only for its stores, but Rollup's small-chunk merge (experimentalMinChunkSize,
 * below) folded a small shared chunk into a theme's chunk when it saw no reason not to: with the Litekart
 * themes as packages, consent-banner.svelte landed in Wine's home page chunk, and every store downloaded
 * Wine's and Organic's home pages (21 KB gzipped) on a default store's home page. Rollup never merges into a
 * chunk whose side effects would then run where they did not before, so each theme's parts entry gets one.
 */
function themePartsSideEffect(): Plugin {
	return {
		name: 'theme-parts-side-effect',
		transform(code, id) {
			const theme = /[\\/]src[\\/]themes[\\/]([^\\/]+)[\\/]components\.ts$/.exec(id)?.[1]
			if (!theme || !STORE_THEMES.has(theme)) return null
			return { code: `${code}\n;(globalThis.__themeParts ??= []).push(${JSON.stringify(theme)})\n`, map: null }
		}
	}
}

const LITEKART_CONNECTOR = '@misiki/litekart-connector'
const CONNECTOR_NAME = /^@misiki\/[a-z0-9-]+-connector$/

// Every @misiki/*-connector this project installs.
const installedConnectors = () => {
	const pkg = require('./package.json')
	return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((name) => CONNECTOR_NAME.test(name))
}

/**
 * Which backend this build runs on — resolved once, here, and handed to the rest of the build as
 * the `$connector` alias. This is the whole backend switch: nothing under src/ names a connector
 * package, so attaching a different one never means editing this repo.
 *
 * `PUBLIC_CONNECTOR` wins when set. That is the escape hatch for a connector this repo has never
 * heard of (`@my-co/custom-connector`) and for a project that deliberately installs several.
 * Otherwise the single installed connector is it, and `bun add @misiki/shopify-connector` is the
 * entire migration.
 *
 * Failing here is deliberate. A specifier that resolves to a package nobody installed is what
 * produces `Rollup failed to resolve import "@misiki/…-connector"` minutes into a Docker build with
 * nothing naming the cause. These messages name it before the build starts.
 */
const activeConnector = (override?: string) => {
	if (override) return override
	const installed = installedConnectors()
	if (installed.length === 1) return installed[0]
	if (installed.length === 0) {
		throw new Error(
			'No commerce connector is installed. Add the backend this storefront runs on — e.g. ' +
				'`bun add @misiki/shopify-connector` — or set PUBLIC_CONNECTOR to the package to use.'
		)
	}
	// Several are installed. Litekart is the documented stock choice, so prefer it over guessing.
	if (installed.includes(LITEKART_CONNECTOR)) return LITEKART_CONNECTOR
	throw new Error(
		`Several commerce connectors are installed (${installed.join(', ')}) and none is the stock ` +
			'Litekart one, so which to run on is ambiguous. Set PUBLIC_CONNECTOR to pick one.'
	)
}

/** `@misiki/x-cart-connector` → `x-cart`: the short name the env convention and rest-guard key on. */
const connectorShortName = (specifier: string) => specifier.replace(/^@[^/]+\//, '').replace(/-connector$/, '')

// @misiki/kitcommerce-core declares @misiki/litekart-connector as a peerDependency and imports it by
// name in dist/composables/my-reviews-renderer.svelte, which the $lib/core/composables barrel pulls
// into every build. On a storefront that swapped connectors that package isn't installed, so Rollup
// fails to resolve it and the build dies on a backend the store doesn't even use. Every @misiki
// connector is a fork exposing the same service surface, so point that one specifier at the
// installed connector. Scoped to importers inside kitcommerce-core: a literal
// '@misiki/litekart-connector' written in this repo keeps meaning exactly what it says.
const connectorPeerShim = (connector: string | null): Plugin => ({
	name: 'connector-peer-shim',
	enforce: 'pre',
	async resolveId(source, importer, options) {
		if (!connector || connector === LITEKART_CONNECTOR) return null
		if (source !== LITEKART_CONNECTOR || !importer) return null
		if (!/[\\/]@misiki[\\/]kitcommerce-core[\\/]/.test(importer)) return null
		// The SSR build externalises connector packages, so hand back the bare specifier and keep it
		// external — resolving it to a file path here makes Rollup treat the same package as internal
		// in one place and external in another ("resolved as a module now, but it was an external
		// module before"). The client build bundles it, so resolve it properly there.
		if (options?.ssr) return { id: connector, external: true }
		const resolved = await this.resolve(connector, importer, { ...options, skipSelf: true })
		return resolved?.id ?? null
	}
})

export default defineConfig(({ command, mode, isSsrBuild }) => {
	const env = loadEnv(mode, process.cwd(), '')
	const connector = activeConnector(env.PUBLIC_CONNECTOR)
	return {
		plugins: [connectorPeerShim(connector), noIpLookup(), themePartsSideEffect(), threeDecoders(), sveltekit()],
		// The one place a connector package is named. `$connector` is what src/lib/core/connectors/
		// active.ts imports, and `__CONNECTOR_NAME__` is the fallback short name for connectors old
		// enough not to export a `connectorName` marker of their own (Litekart 2.0.x is one).
		define: {
			__CONNECTOR_NAME__: JSON.stringify(connectorShortName(connector))
		},
		resolve: {
			alias: [
				{ find: '$connector', replacement: connector },
				{ find: /^\$connector$/, replacement: connector }
			],
			// @misiki/kitcommerce-core ships its own nested copy of svelte-sonner, so its components
			// (the address form renderer, the cart store, …) called `toast()` on a different module
			// instance from the `<Toaster />` mounted in src/routes/+layout.svelte. Every error routed
			// through a toast — a rejected address field, a failed save — silently rendered nowhere,
			// which is what made Save Address look dead. One instance, one toast store.
			dedupe: ['svelte-sonner']
		},
		ssr: {
			noExternal: ['bits-ui']
		},
		build: {
			rollupOptions: {
				output: {
					// Left alone, Rollup gave every page ~180 scripts, most under 2 KB (one lucide icon,
					// one piece of the Svelte runtime each), and a phone fetched them in 4–5 rounds. This
					// folds a chunk under 20 KB into a chunk that loads on the same pages. 50 KB saved only
					// five more files on the home page, so it stays at 20 KB.
					experimentalMinChunkSize: 20_000,
					// Icons are shared by too many different page sets for the line above to merge them:
					// the home page alone pulled 42 one-icon files. The ~160 the store uses are
					// near-identical SVG arrays that compress well together, so they ship as one file. Client only; the server build
					// has no network round trips to save.
					// A theme package's styles and parts (src/themes/<id>, not its theme.json, which every page
					// reads) are files of their own: the merge above folds code with no side effects into any
					// chunk, and put Heirloom's styles into a script every page loads.
					manualChunks: isSsrBuild
						? undefined
						: (id) => {
								if (id.includes('/node_modules/@lucide/svelte/')) return 'icons'
								const theme = /\/src\/themes\/([^/]+)\/(?!theme\.json)([^?]*)/.exec(id)
								if (!theme) return undefined
								// The styles apart from the parts: the browser takes the styles from the page itself.
								if (theme[2] === 'styles.css') return 'theme-' + theme[1] + '-styles'
								// Not a store theme's parts: a manual chunk takes in every module its modules import,
								// and theirs import the product card, the newsletter form and the cart, so every page
								// loaded those from the theme's file (45 KB gzipped more for every store). Rollup
								// chunks them as the dynamic imports they are, shared code apart.
								if (STORE_THEMES.has(theme[1])) return undefined
								return 'theme-' + theme[1]
							}
				}
			}
		},
		optimizeDeps: {
			exclude: ['$connector', 'kitcommerce.config']
		},
		//preview: { port: 80, strictPort: true, host: true },
		server: {
			allowedHosts: true, // Required, else Vite answers "Blocked request. This host is not allowed." for a store's own domain.
			host: true,
			port: 3000,
			proxy: {
				'/medusa': {
					target: env.PUBLIC_MEDUSA_API_URL || 'http://localhost:9000', // Backend server URL
					changeOrigin: true, // Required for CORS
					secure: false, // Disable SSL verification if needed
					rewrite: (path) => path.replace(/^\/medusa/, '')
				},
				'/api': {
					target: env.PUBLIC_LITEKART_API_URL || 'http://localhost:7000', // Backend server URL
					changeOrigin: true, // Required for CORS
					secure: false, // Disable SSL verification if needed
					rewrite: (path) => path.replace(/^\/api/, 'api') // Remove `/api` prefix
				},
				'/static': {
					target: env.PUBLIC_LITEKART_API_URL || 'http://localhost:7000', // Backend server URL
					changeOrigin: true, // Required for CORS
					secure: false, // Disable SSL verification if needed
					rewrite: (path) => path.replace(/^\/static/, 'static') // Remove `/static` prefix
				}
			}
		}
	}
})
