import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { THEMES, hasThemeStyles, loadThemeComponents, themeManifest, themePackage, withThemeOptions } from '../src/lib/theme/registry'
import { getThemeFontsUrl, preloadsInter, resolveStorefrontTheme, themeBarColor } from '../src/lib/theme/index'
import { THEME_SLOTS, type ThemeManifest } from '../src/lib/theme/contract'
import { CATALOG_FILE, RUNTIME_FILE, buildCatalog, buildRuntime } from '../scripts/themes-catalog.mjs'

// The theme contract (docs/theme-architecture.md): each src/themes/<id> is self-contained, so the
// registry can load it for its own stores only and adding one edits no core file.
const root = path.resolve(__dirname, '..')
const themesDir = path.join(root, 'src/themes')
const folders = fs.readdirSync(themesDir).filter((f) => fs.statSync(path.join(themesDir, f)).isDirectory())
const schema = JSON.parse(fs.readFileSync(path.join(themesDir, 'theme.schema.json'), 'utf8'))
// Each manifest whole, as the catalogue and the engine see it (the registry keeps only part).
const files: ThemeManifest[] = folders.map((f) => JSON.parse(fs.readFileSync(path.join(themesDir, f, 'theme.json'), 'utf8')))
const CATALOG_FIELDS = ['order', 'summary', 'tokens', 'fonts', 'home', 'previews'] as const

describe('theme runtime file', () => {
	it('is what the manifests make, and holds no catalogue field', () => {
		const have = fs.readFileSync(RUNTIME_FILE, 'utf8').replace(/\r\n/g, '\n')
		expect(have, 'run `bun run themes:catalog`').toBe(buildRuntime())
		for (const entry of Object.values(JSON.parse(have)) as Record<string, unknown>[]) {
			for (const key of ['summary', 'tokens', 'home', 'previews', 'order']) expect(entry).not.toHaveProperty(key)
		}
	})
})

describe('theme packages', () => {
	it('registers every folder by its theme.json, under its own id', () => {
		expect(THEMES.map((t) => t.id).sort()).toEqual([...folders].sort())
		for (const id of folders) expect(themeManifest(id)?.id).toBe(id)
		expect(themeManifest('no-such-theme')).toBeNull()
		expect(themeManifest(null)).toBeNull()
	})

	it('keeps each manifest to the schema the engine and admin read', () => {
		const allowed = Object.keys(schema.properties)
		for (const t of files) {
			for (const key of schema.required) expect(t, `${t.id}.${key}`).toHaveProperty(key)
			for (const key of Object.keys(t)) expect(allowed, `${t.id} has unknown field ${key}`).toContain(key)
			expect(t.id).toMatch(new RegExp(schema.properties.id.pattern))
			expect(['layout', 'store', 'legacy']).toContain(t.kind)
		}
		// The registry reads only the fields the storefront draws from, each the file's own.
		for (const t of THEMES) {
			const file = files.find((f) => f.id === t.id)!
			for (const [key, value] of Object.entries(t)) expect(value, `${t.id}.${key}`).toEqual(file[key as keyof ThemeManifest])
			expect(Object.keys(t).sort()).toEqual(['components', 'full', 'id', 'kind', 'name', 'options', 'signature', ...(t.fonts ? ['fonts'] : []), ...(t.themeColor ? ['themeColor'] : [])].sort())
		}
	})

	// Phase 3: the engine's Premium themes list, its full themes and each theme's home page are these
	// fields, through themes.catalog.json (GoCommerce ext/layouts/catalog.go reads it the same way).
	it('gives a theme the engine lists every catalogue field, kept to what the engine draws', () => {
		const listed = files.filter((t) => t.order !== undefined)
		const orders = listed.map((t) => t.order).sort((a, b) => a! - b!)
		expect(new Set(orders).size, 'two themes share an order').toBe(orders.length)
		for (const t of files) {
			// `fonts` is shared with store themes' own faces (stylesheet, inter): only heading and body are the catalogue's.
			const present = CATALOG_FIELDS.filter((k) => (k === 'fonts' ? t.fonts?.heading !== undefined : t[k] !== undefined))
			expect(present, `${t.id}: catalogue fields come all together or not at all`).toEqual(present.length ? [...CATALOG_FIELDS] : [])
		}
		for (const t of listed) {
			expect(t.kind, `${t.id}: only layout themes are catalogued`).toBe('layout')
			const { tokens, fonts, home, previews } = t as Required<ThemeManifest>
			for (const k of ['background', 'text', 'accent', 'muted']) expect(typeof tokens[k], `${t.id}.tokens.${k}`).toBe('string')
			expect(tokens, `${t.id}: faces belong in fonts`).not.toHaveProperty('heading_font')
			expect(tokens, `${t.id}: faces belong in fonts`).not.toHaveProperty('body_font')
			// A store that copied the theme into its home page is recognised by these, so they must be the theme's.
			if (t.signature)
				expect(t.signature, t.id).toEqual({ heading_font: fonts.heading, body_font: fonts.body, background: tokens.background, accent: tokens.accent })
			const from = home.sections.flatMap((s) => ('from' in s ? [s.from] : []))
			expect([...from].sort(), `${t.id}: each of the look's sections once`).toEqual(['benefits', 'grid', 'hero', 'story'])
			for (const s of home.sections) if (!('from' in s)) expect(s.id && s.type, `${t.id}: a new section has an id and a type`).toBeTruthy()
			expect(previews.card).toBe(`/_panel/images/themes/${t.id}.webp`)
		}
	})

	it('has a themes.catalog.json that is what the manifests make', () => {
		const have = fs.readFileSync(CATALOG_FILE, 'utf8').replace(/\r\n/g, '\n')
		expect(have, 'run `bun run themes:catalog`').toBe(buildCatalog())
		const ids = JSON.parse(have).themes.map((t: ThemeManifest) => t.id)
		expect(ids).toEqual([...ids].sort())
		expect(ids).toEqual(files.map((t) => t.id).sort())
	})

	it('names a full theme only by the engine, and every other one by a signature no other theme shares', () => {
		const seen = new Set<string>()
		for (const t of THEMES) {
			if (t.full) {
				expect(t.signature, t.id).toBeNull()
				continue
			}
			expect(t.signature, t.id).not.toBeNull()
			const key = JSON.stringify(t.signature)
			expect(seen.has(key), `${t.id} shares a signature`).toBe(false)
			seen.add(key)
		}
	})

	it('gives every theme a styles.css scoped to its own theme, so loading only that theme loses nothing', () => {
		for (const t of THEMES) {
			// The Litekart themes moved as they were: their tokens in app.css, their styles in their parts.
			if (t.kind === 'legacy') continue
			expect(hasThemeStyles(t.id), t.id).toBe(true)
			// A layout draws over the default theme's shell, a store theme is the shell's data-theme.
			const scope = t.kind === 'layout' ? `[data-layout='${t.id}']` : `[data-theme='${t.id}']`
			const scoped = (s: string) => s.includes(scope) || (t.kind === 'store' && s.includes(`[data-theme=${t.id}]`))
			const css = postcss.parse(fs.readFileSync(path.join(themesDir, t.id, 'styles.css'), 'utf8'))
			const loose: string[] = []
			css.walkRules((rule) => {
				let under = false
				for (let p = rule.parent; p && p.type === 'atrule'; p = p.parent as typeof rule.parent) {
					const at = p as postcss.AtRule
					if (/keyframes$/.test(at.name)) return
					// An @scope whose root is under the theme scopes every rule in it.
					if (at.name === 'scope' && scoped(at.params.split(/\)\s*to\s*\(/)[0])) under = true
				}
				if (under) return
				for (const s of rule.selectors) if (!scoped(s)) loose.push(s)
			})
			expect(loose, `${t.id}: rules outside ${scope}`).toEqual([])
		}
	})

	it('exports exactly the parts each manifest says it replaces, with no styles of their own', async () => {
		for (const t of THEMES) {
			for (const slot of t.components) expect(THEME_SLOTS).toContain(slot)
			const parts = await loadThemeComponents(t.id)
			expect(Object.keys(parts).sort(), t.id).toEqual([...t.components].sort())
			if (t.kind === 'legacy') continue
			for (const file of fs.readdirSync(path.join(themesDir, t.id)).filter((f) => f.endsWith('.svelte'))) {
				expect(fs.readFileSync(path.join(themesDir, t.id, file), 'utf8'), `${t.id}/${file}`).not.toMatch(/<style[\s>]/)
			}
		}
		expect(await loadThemeComponents(null)).toEqual({})
		expect(await loadThemeComponents('no-such-theme')).toEqual({})
	}, 60_000) // compiles every theme's parts, the store themes' headers and home pages among them

	it('gives every theme package its own missing page, the premium themes sharing one', async () => {
		// Before, only Heirloom had one and the other premium themes fell back to the plain core 404.
		const shared = (await import('../src/lib/theme/ThemeNotFound.svelte')).default
		for (const t of THEMES) {
			// The Litekart themes never had one; core's missing page is theirs.
			if (t.kind === 'legacy') continue
			const { NotFound } = await loadThemeComponents(t.id)
			expect(NotFound, t.id).toBeTruthy()
			// The full themes (Heirloom, Runway, Market Day, Playground) and the store themes draw their own.
			if (t.full || t.kind === 'store') continue
			expect(NotFound, t.id).toBe(shared)
			// The shared markup is plain; the look is the theme's, so each one dresses the hooks.
			expect(fs.readFileSync(path.join(themesDir, t.id, 'styles.css'), 'utf8'), t.id).toContain(`[data-layout='${t.id}'] .tnf__`)
		}
		// A theme's parts are manual chunks and Rollup pulls their imports in with them; importing the
		// store config through the taxonomy from here broke the server build, so the page imports nothing.
		expect(fs.readFileSync(path.join(root, 'src/lib/theme/ThemeNotFound.svelte'), 'utf8')).not.toMatch(/^\s*import\s/m)
	}, 30_000)

	it('dresses the bag, search and account pages in every theme, the Litekart ones too', () => {
		// T103 (owner, 28 Dec 2026): a theme is the whole store, not a home page. Before, only some themes
		// touched the bag and none touched search results or the account pages, which kept the default look.
		const hooks = ['.cart-line', '.cart-summary', '.cart-empty', '.ed-plp--search', '.ed-empty', '.search-dialog', '.acct-nav__link', '.acct-card', '.acct-empty', '.auth-panel', '.signin__panel']
		for (const t of THEMES) {
			const file = path.join(themesDir, t.id, 'styles.css')
			expect(fs.existsSync(file), t.id).toBe(true)
			const text = fs.readFileSync(file, 'utf8')
			for (const hook of hooks) expect(text, `${t.id} ${hook}`).toContain(hook)
			expect(text, `${t.id}: a reduced-motion path`).toContain('prefers-reduced-motion: reduce')
			if (t.kind !== 'legacy') continue
			// The scope rule above skips the Litekart themes; their new file still keeps to its own theme.
			const loose: string[] = []
			postcss.parse(text).walkRules((rule) => {
				if (rule.parent?.type === 'atrule' && /keyframes$/.test((rule.parent as postcss.AtRule).name)) return
				for (const s of rule.selectors) if (!s.includes(`[data-theme='${t.id}']`)) loose.push(s)
			})
			expect(loose, `${t.id}: rules outside its theme`).toEqual([])
		}
	})

	it('dresses the rest of the store in every theme the panel lists: pages, orders, menu and loading', () => {
		// T125 (owner, 28 Dec 2026: "Build all premium themes now"): the static pages, the collection and
		// category indexes, the order confirmation, status and lookup pages, the failed payment, the phone
		// menu and the loading skeletons kept the default look in every theme. tests/theme-pages.spec.ts
		// checks each of these is dressed on the page; this keeps a theme from dropping one unnoticed.
		const hooks = [
			'.legal-page',
			'.faq',
			'.contact-page',
			'.coll-tile',
			'.coll-page',
			'.cat-card',
			'.order-done',
			'.order-done__mark',
			'.ord-card',
			'.ord-lookup',
			'.ed-drawer',
			'.skel',
			'.checkout-option',
			'.checkout-summary',
			'.tnf__title'
		]
		for (const t of THEMES.filter((t) => t.kind !== 'legacy')) {
			const text = fs.readFileSync(path.join(themesDir, t.id, 'styles.css'), 'utf8')
			for (const hook of hooks) expect(text, `${t.id} ${hook}`).toContain(hook)
			expect(text, `${t.id}: a reduced-motion path`).toContain('prefers-reduced-motion: reduce')
		}
	})

	it('loads a store theme by the name the engine gives it, and nothing for a store on another theme', async () => {
		for (const id of ['aurum', 'garden-bazaar']) {
			expect(themeManifest(id)?.kind, id).toBe('store')
			const theme = resolveStorefrontTheme({}, 'example.com', { store_theme: id })
			expect(theme).toMatchObject({ name: id, layout: null })
			expect(themePackage(theme)).toBe(id)
			const parts = await loadThemeComponents(themePackage(theme))
			for (const slot of ['NotFound', 'Nav', 'Footer', 'Home', 'Homepage']) expect(parts, `${id}.${slot}`).toHaveProperty(slot)
			expect(themeBarColor(id), id).toMatch(/^#[0-9a-f]{6}$/)
		}
		// Each one's own faces, from its manifest.
		expect(getThemeFontsUrl('aurum')).toContain('family=Prata')
		expect(preloadsInter('aurum', null)).toBe(false)
		expect(getThemeFontsUrl('garden-bazaar')).toBeNull()
		expect(preloadsInter('garden-bazaar', null)).toBe(true)
		// Only the engine names a store theme: the store payload asking for one gets the default theme.
		expect(resolveStorefrontTheme({ theme: 'aurum' }, 'example.com', {}).name).toBe('default')
		expect(themePackage(resolveStorefrontTheme({}, 'example.com', {}))).toBeNull()
		expect(themePackage({ name: 'default', layout: 'heirloom' })).toBe('heirloom')
		expect(themeBarColor('default')).toBeNull()
		expect(withThemeOptions('garden-bazaar', { pdp_gallery: 'carousel' })).toEqual({ pdp_gallery: 'carousel' })
	}, 30_000)

	it("loads a Litekart theme by the store's own theme name, with its own home page", async () => {
		for (const id of ['lime', 'noor', 'wine', 'organic']) {
			expect(themeManifest(id)?.kind, id).toBe('legacy')
			const theme = resolveStorefrontTheme({ theme: id }, 'example.com', {})
			expect(theme.name, id).toBe(id)
			expect(themePackage(theme)).toBe(id)
			// A theme without its own home page once fell open onto the default theme's between its header and footer.
			expect((await loadThemeComponents(id)).Homepage, id).toBeTruthy()
		}
		expect(Object.keys(await loadThemeComponents('lime')).sort()).toEqual(['Footer', 'Homepage', 'Nav', 'ProductCard'])
		expect(getThemeFontsUrl('noor')).toContain('family=Cinzel')
		expect(getThemeFontsUrl('lime')).toBeNull()
		expect(preloadsInter('wine', null)).toBe(false)
	}, 60_000)

	it('is reached by core code only through the registry', () => {
		const offenders: string[] = []
		const walk = (dir: string) => {
			for (const f of fs.readdirSync(dir)) {
				const p = path.join(dir, f)
				if (fs.statSync(p).isDirectory()) {
					if (p !== themesDir) walk(p)
				} else if (/\.(ts|js|svelte)$/.test(f) && !p.endsWith(path.join('lib', 'theme', 'registry.ts'))) {
					if (/['"`](?:\$lib\/\.\.\/themes|\/src\/themes|(?:\.\.\/)+themes)\//.test(fs.readFileSync(p, 'utf8'))) offenders.push(path.relative(root, p))
				}
			}
		}
		walk(path.join(root, 'src'))
		expect(offenders).toEqual([])
	}, 30_000) // reads every source file
})
