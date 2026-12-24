import { describe, expect, it } from 'vitest'
import { fixedRowLabel, quickLinks } from '$lib/components/nav/quick-links'

type Row = { name: string; link?: string; children?: Row[] }
const pick = (rows: Row[]) =>
	quickLinks(rows, (r) => r.link ?? '', (r) => !!r.children?.length).map(({ row, index }) => `${index}:${row.name}`)

describe('quickLinks', () => {
	it('drops leaves that repeat the fixed Home and All products rows, keeping menu indices', () => {
		const rows: Row[] = [
			{ name: 'Home', link: '/' },
			{ name: 'Women', link: '/women', children: [{ name: 'Sarees', link: '/women-sarees' }] },
			{ name: 'Shop', link: '/products/' },
			{ name: 'Contact', link: '/contact-us' },
			{ name: 'Blank' }
		]
		expect(pick(rows)).toEqual(['1:Women', '3:Contact'])
	})

	it('keeps a filtered listing, an outside link and a parent pointing home', () => {
		const rows: Row[] = [
			{ name: 'Sale', link: '/products?sort=-discount' },
			{ name: 'Blog', link: 'https://example.com/' },
			{ name: 'All', link: '/', children: [{ name: 'Men', link: '/men' }] }
		]
		expect(pick(rows)).toEqual(['0:Sale', '1:Blog', '2:All'])
	})

	it('copes with no menu', () => {
		expect(pick(undefined as unknown as Row[])).toEqual([])
	})
})

describe('fixedRowLabel', () => {
	const label = (rows: Row[], path: '/' | '/products', fallback: string, host?: string) =>
		fixedRowLabel(rows, (r) => r.link ?? '', (r) => !!r.children?.length, path, fallback, host)

	it("uses the merchant's own name for the same path", () => {
		const rows: Row[] = [{ name: 'Start', link: '/' }, { name: 'Shop', link: '/products/' }]
		expect(label(rows, '/products', 'All products')).toBe('Shop')
		expect(label(rows, '/', 'Home')).toBe('Start')
	})

	it('falls back when the menu has no such item', () => {
		const rows: Row[] = [{ name: 'Sale', link: '/products?sort=-discount' }, { name: 'Women', link: '/products', children: [{ name: 'x', link: '/x' }] }]
		expect(label(rows, '/products', 'All products')).toBe('All products')
		expect(label(rows, '/', 'Home')).toBe('Home')
		expect(label(undefined as unknown as Row[], '/', 'Home')).toBe('Home')
	})

	it("matches a full URL on the store's own host only", () => {
		const rows: Row[] = [{ name: 'Shop', link: 'https://thecleanskinco.in/products' }, { name: 'Away', link: 'https://example.com/' }]
		expect(label(rows, '/products', 'All products', 'thecleanskinco.in')).toBe('Shop')
		expect(label(rows, '/', 'Home', 'thecleanskinco.in')).toBe('Home')
		expect(label(rows, '/products', 'All products', 'other.in')).toBe('All products')
	})
})
