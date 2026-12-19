import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { productHref } from '../src/lib/product/href'
// SvelteKit's own router, so the test asks the question the app asks: which route does this
// address reach, and with what `params.slug`. Imported by path: the package exports hide it.
// @ts-expect-error internal module, shipped without a declaration file
import { exec, parse_route_id } from '../node_modules/@sveltejs/kit/src/utils/routing.js'
// @ts-expect-error internal module, shipped without a declaration file
import { decode_params, decode_pathname } from '../node_modules/@sveltejs/kit/src/utils/url.js'

// All In One Store, 19 Dec 2026: some products opened from search and others did not. Product
// links were built as `/products/${slug}` with the slug pasted in raw, and a store may type or
// import a slug with punctuation in it (GoCommerce keeps it, folding only whitespace). Those
// products, and only those, lost their page.

const { pattern, params } = parse_route_id('/products/[slug]')

/** What the product page receives for a link, or null when the link reaches no product page. */
function slugReached(href: string): string | null {
	const url = new URL(href, 'https://shop.example')
	const match = pattern.exec(decode_pathname(url.pathname))
	if (!match) return null
	const found = exec(match, params, {})
	return found ? decode_params(found).slug : null
}

const awkward = [
	'plain-product',
	'50%-off-mug',
	'%e0%a4%b8%e0%a4%be%e0%a4%a1%e0%a4%bc%e0%a5%80', // a WooCommerce export's percent-encoded slug, stored as typed
	'rice-1/2-kg',
	'combo#2',
	'what-is-this?',
	'salt-&-pepper',
	'Red-Saree',
	'साड़ी-लाल',
	'a+b',
	"kid's-tee"
]

describe('productHref', () => {
	it.each(awkward)('takes %s to its own product page', (slug) => {
		const href = productHref(slug)
		const url = new URL(href, 'https://shop.example')
		expect(url.search).toBe('')
		expect(url.hash).toBe('')
		expect(slugReached(href)).toBe(slug)
	})

	it('shows what the raw link did to the same slugs', () => {
		const raw = (slug: string) => {
			try {
				return slugReached(`/products/${slug}`)
			} catch {
				return 'malformed'
			}
		}
		expect(raw('combo#2')).toBe('combo')
		expect(raw('what-is-this?')).toBe('what-is-this')
		expect(raw('rice-1/2-kg')).toBe(null)
		expect(raw('50%-off-mug')).toBe('malformed')
	})

	it('keeps a query or fragment as given, after the slug', () => {
		expect(productHref('combo#2', '?variant_id=7')).toBe('/products/combo%232?variant_id=7')
		expect(productHref('mug', '#review')).toBe('/products/mug#review')
	})

	it('never writes "undefined" into a link', () => {
		expect(productHref(undefined)).toBe('/products/')
		expect(productHref(null)).toBe('/products/')
		expect(productHref(42)).toBe('/products/42')
	})
})

// Every product link goes through productHref (or encodes the slug itself), so a new card or list
// cannot bring the raw link back. Package-owned code and the out-of-scope themes are not ours.
describe('product links in the storefront', () => {
	const root = join(__dirname, '..', 'src')
	const skip = [join('lib', 'core'), ...['wine', 'organic', 'lime', 'noor'].map((t) => join('lib', 'theme', t))]
	const files: string[] = []
	const walk = (dir: string) => {
		for (const name of readdirSync(dir)) {
			const path = join(dir, name)
			const rel = relative(root, path)
			if (skip.some((s) => rel === s || rel.startsWith(s + sep))) continue
			if (statSync(path).isDirectory()) walk(path)
			else if (/\.(svelte|ts|js)$/.test(name)) files.push(path)
		}
	}
	walk(root)

	it('do not paste a raw slug after /products/', () => {
		const raw = /\/products\/(\{|\$\{)/
		const offenders = files.flatMap((file) =>
			readFileSync(file, 'utf8')
				.split(/\r?\n/)
				.map((line, i) => ({ line, at: `${relative(root, file)}:${i + 1}` }))
				.filter(({ line }) => raw.test(line) && !line.includes('encodeURIComponent') && !/^\s*(\*|\/\/)/.test(line))
				.map(({ at }) => at)
		)
		expect(offenders).toEqual([])
	})
})
