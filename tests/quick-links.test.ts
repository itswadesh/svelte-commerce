import { describe, expect, it } from 'vitest'
import { quickLinks } from '$lib/components/nav/quick-links'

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
