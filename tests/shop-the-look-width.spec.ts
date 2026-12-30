import { test, expect } from '@playwright/test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'

// Shop the look on a phone. The strip of looks scrolls sideways but was position: static, so the
// hidden label of each size picker (sr-only, position: absolute) escaped its clipping and made the
// whole page as wide as the strip: the page scrolled sideways and the chat button sat off screen.
//
// Needs no app or backend: the real section is rendered on the server and styled by Tailwind, then
// measured in Chrome. `npx playwright test shop-the-look-width`.

// What the section reads from the app, stood in for.
const STUBS: Record<string, string> = {
	'$app/state': 'export const page = { data: {} }',
	'$lib/core/utils': 'export const formatPrice = (n) => String(n); export const cn = (...c) => c.join(" ")',
	'$lib/core/stores/index.js': 'export const getCartState = () => ({})',
	'$lib/core/components/image/lazy-img.svelte': 'export default () => {}',
	'$lib/components/common/spinner.svelte': 'export default () => {}',
	entry: `export { render } from 'svelte/server'
export { default as Section } from '${resolve('src/lib/composer/sections/ShopTheLook.svelte').replaceAll('\\', '/')}'`
}

const IMAGE = '/look.jpg'
const products = [1, 2, 3].map((id) => ({
	id: String(id),
	slug: `p${id}`,
	title: `Piece ${id}`,
	price: 100,
	options: [{ name: 'Size' }],
	variants: [
		{ id: `${id}s`, title: 'S', price: 100, stock: 5 },
		{ id: `${id}m`, title: 'M', price: 100, stock: 5 }
	]
}))
const section = { id: 'l', type: 'shop-the-look', settings: { looks: products.map((p) => ({ image: IMAGE, products: [p.id] })) }, products }

async function pageHtml() {
	const bundle: any = await build({
		configFile: false,
		logLevel: 'error',
		// The repo's tsconfig extends a generated file; the section needs none of it.
		esbuild: { tsconfigRaw: '{}' },
		plugins: [
			{
				name: 'stubs',
				enforce: 'pre',
				resolveId: (id) => (id in STUBS ? `\0${id}` : null),
				load: (id) => (id.startsWith('\0') ? STUBS[id.slice(1)] : null)
			},
			svelte({ configFile: false, compilerOptions: { css: 'injected' } })
		],
		// The stubbed $lib modules keep their names (aliases run before plugins); the rest of $lib is the real one.
		resolve: { alias: [{ find: /^\$lib\/(?!core\/|components\/common\/spinner)/, replacement: `${resolve('src/lib')}/` }] },
		ssr: { noExternal: true },
		build: { ssr: true, write: false, rollupOptions: { input: 'entry', output: { inlineDynamicImports: true } } }
	})
	const file = join(mkdtempSync(join(tmpdir(), 'stl-')), 'section.mjs')
	writeFileSync(file, bundle.output[0].code)
	const { render, Section } = await import(pathToFileURL(file).href)
	const { head, body } = render(Section, { props: { section } })
	const css = await postcss([tailwindcss({ content: [{ raw: body, extension: 'html' }] })]).process(
		'@tailwind base; @tailwind components; @tailwind utilities;',
		{ from: undefined }
	)
	return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css.css} .page-width { width: calc(100% - 2 * var(--container-gutter, 16px)); margin-inline: auto }</style>${head}</head><body>${body}</body></html>`
}

for (const width of [360, 390]) {
	test(`shop the look does not widen the page at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 800 })
		await page.setContent(await pageHtml())

		// The strip itself scrolls, and the pickers with their hidden labels are drawn.
		await expect(page.locator('.stl__list label.sr-only')).toHaveCount(3)
		expect(await page.locator('.stl__list').evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
	})
}
