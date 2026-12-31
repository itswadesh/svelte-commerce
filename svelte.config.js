import adapter from '@sveltejs/adapter-node'
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'

// The one inline event handler the storefront's pages carry: Svelte 5 writes onload and onerror
// with this text on server-rendered elements that listen for them (pictures, mostly), so it can
// replay a load or error that came before hydration. A Content-Security-Policy refuses inline
// handlers unless it names each one's hash beside 'unsafe-hashes', which allows that exact text
// and nothing else: an injected onerror="..." with any other code is still refused. The text is
// Svelte's (compiler/phases/3-transform/server/visitors/shared/element.js); tests/csp.test.ts fails
// if an upgrade changes it.
export const SVELTE_EVENT_REPLAY = 'this.__e=event'
const svelteEventReplayHash = /** @type {`sha256-${string}`} */ (`sha256-${createHash('sha256').update(SVELTE_EVENT_REPLAY).digest('base64')}`)
// `version.name` is baked into BOTH the client and server bundles and is what SvelteKit derives its
// per-app `__sveltekit_<hash>` global from. The client and server are built in SEPARATE passes, so
// this MUST resolve to the SAME value in both passes. A *wall-clock* timestamp (`new Date()` here)
// does NOT — each pass captures a different instant, so the client ends up reading a
// `__sveltekit_<hash>` global the server never defined, throwing "Cannot read properties of undefined
// (reading 'env')" on every page in production.
//
// So we still key it to the commit — but surface it as the commit's TIMESTAMP (shown in the footer)
// rather than its sha. The commit time is deterministic for a given commit, so it's identical across
// both passes AND changes on every real deploy (keeping the client's redeploy check — the `updated`
// store polled below — working). Docker builds that .dockerignore `.git` can't run git, so they pass
// a pre-rendered `BUILD_TIME` string instead (computed ONCE per build; see the Dockerfile).
/** @param {number} n */
function pad(n) {
	return String(n).padStart(2, '0')
}
/** @param {number} epochSeconds */
function formatUTC(epochSeconds) {
	const d = new Date(epochSeconds * 1000)
	return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
}
// Kept as `.js`, not `.ts`: SvelteKit/vite-plugin-svelte load this file with a bare Node `import()`,
// which can't strip types before Node 22.18 — a `.ts` config crashes `npm run dev` with
// ERR_UNKNOWN_FILE_EXTENSION on Node 20/22.
function resolveVersion() {
	// A `yyyy-mm-dd hh:mm:ss` string baked once per build (Docker path). Must be identical in both passes.
	if (process.env.BUILD_TIME) return process.env.BUILD_TIME
	try {
		// `%ct` = committer date as a unix timestamp — fixed for a commit, so both passes agree.
		const epoch = Number(execSync('git show -s --format=%ct HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim())
		if (Number.isFinite(epoch) && epoch > 0) return formatUTC(epoch)
	} catch {
		// fall through
	}
	// No BUILD_TIME and no .git: keep per-deploy version detection working with the sha if present,
	// else a STABLE constant. A per-build-unique value here would reintroduce the pass mismatch.
	return process.env.GIT_SHA || 'app'
}
const appVersion = resolveVersion()

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),

	// Page sections load as their own scripts (src/lib/composer/registry.ts), so the stylesheet Vite
	// splits out for each reaches the browser only with that script, after the first paint: the server
	// HTML drew a store's opening picture and buttons unstyled, and they jumped when it came (layout
	// shift 0.04 on a phone, 2026-12-14). The sections, the parts they share and the theme product cards
	// they show (and the Litekart themes' parts in src/themes) carry their styles in the component instead, which the server writes into the page head
	// for exactly the components it drew.
	vitePlugin: {
		dynamicCompileOptions: ({ filename }) => (/[\\/]src[\\/](lib[\\/](composer|theme)|themes)[\\/]/.test(filename) ? { css: 'injected' } : undefined)
	},

	kit: {
		alias: {
			'kitcommerce.config': './kitcommerce.config.ts'
		},
		adapter: adapter(),
		// Inline route/layout CSS into the HTML instead of emitting render-blocking <link> tags.
		// On a production storefront running this theme, the layout stylesheet alone cost 950ms on
		// the FCP critical path (Lighthouse, Moto G Power / Slow 4G); inlining puts those bytes in a
		// document already in flight. Value is in UTF-16 code units, per stylesheet — anything
		// larger than this stays a linked file.
		// 128 Ki, was 256 Ki: the root stylesheet outgrew 256 Ki and has been a linked file since, which puts
		// it after every inlined route stylesheet in the cascade. The premium themes leaving it (src/themes,
		// docs/theme-architecture.md) brought it to about 225 KB, and inlining it again would move it before
		// the route styles and change looks where two rules tie (the listing's "more" button turned from 500 to
		// 600 weight). So it stays linked, as in production today, until that is checked on its own. Every
		// route stylesheet (the largest about 70 KB) stays inlined.
		inlineStyleThreshold: 131072,
		// SvelteKit's own cross-site form check stays off: it compares the Origin with the URL adapter-node
		// builds, and behind the TLS-ending proxy, with no ORIGIN or PROTOCOL_HEADER set, that need not be
		// the address the shopper used. The storefront checks instead, against the Host the proxy passes
		// on (src/lib/server/same-origin.ts, called by every form action and POST route).
		csrf: {
			trustedOrigins: ['*']
		},
		// The Content-Security-Policy. Only scripts carrying the page's nonce (SvelteKit's own and
		// app.html's), or scripts those load ('strict-dynamic': the bundles, then the payment SDKs, consented tags, the store's
		// header code after consent, chat widgets and Klaviyo they add) may run. A script written into
		// the page by anyone else does not. `https:` and 'unsafe-inline' are for browsers older than
		// CSP 3, which ignore them beside a nonce and 'strict-dynamic'. 'unsafe-eval' is for Google Tag
		// Manager, whose custom JavaScript variables need it.
		// Pictures, frames (payment pages, YouTube, Turnstile), fonts and connections may come from any
		// https origin: a store's engine, media host, payment provider and tag vendors are its own choice.
		// SvelteKit sends it as report-only so it passes the page cache and the theme editor's own
		// frame-ancestors; withSecurityHeaders (src/lib/server/security-headers.ts) enforces it.
		csp: {
			// Nonces, not hashes: under 'strict-dynamic' a script trusted by its hash may not import()
			// the app's own modules (Chrome refuses them), and one trusted by its nonce may. The page
			// cache gives every copy it hands out a nonce of its own (html-cache.ts).
			mode: 'nonce',
			reportOnly: {
				'default-src': ['self'],
				'script-src': ['self', 'strict-dynamic', 'unsafe-eval', 'https:', 'unsafe-inline', 'unsafe-hashes', svelteEventReplayHash],
				'style-src': ['self', 'unsafe-inline', 'https:'],
				'img-src': ['self', 'data:', 'blob:', 'https:'],
				'media-src': ['self', 'blob:', 'https:'],
				'font-src': ['self', 'data:', 'https:'],
				// blob: and data: for a product's 3D model (src/lib/components/product-3d): three.js
				// fetches a GLB's own textures from blob: addresses, and a .gltf's buffers are data: URIs.
				'connect-src': ['self', 'https:', 'wss:', 'blob:', 'data:'],
				'frame-src': ['self', 'https:'],
				'worker-src': ['self', 'blob:'],
				'manifest-src': ['self'],
				'object-src': ['none'],
				'base-uri': ['self'],
				'form-action': ['self', 'https:'],
				'report-uri': ['/x/csp-report']
			}
		},
		// Registered by +layout.svelte instead, which leaves it out inside the store's Android app.
		serviceWorker: { register: false },
		version: {
			name: appVersion,
			// No polling: the owner's rule is to look for a new deploy only when the store comes back
			// to the foreground (+layout.svelte), never while it is on screen.
			pollInterval: 0
		}
	}
}

export default config
