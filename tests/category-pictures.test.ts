import { describe, it, expect } from 'vitest'
import { ownCategoryPictures } from '../src/lib/server/category-pictures'

// The core loader dropped every sub-category's picture, so a store's uploads showed as letters
// (All In One Store, 29 Nov 2026). Every category's own picture is read from the engine, at any depth.
describe('a store’s own category pictures', () => {
	const tree = {
		data: [
			{
				slug: 'grocery',
				metadata: { image: '/media/stores/s1/grocery.webp' },
				children: [
					{ slug: 'rice', metadata: { image: '/media/stores/s1/rice.webp' }, children: [{ slug: 'basmati', metadata: { image: 'https://cdn.test/basmati.jpg' } }] },
					{ slug: 'flours', metadata: {} },
					{ slug: 'oil', metadata: null }
				]
			}
		]
	}
	const fetchOf = (status: number, body: unknown, seen: { url?: string; store?: string } = {}) =>
		(async (url: string, init?: RequestInit) => {
			seen.url = url
			seen.store = (init?.headers as Record<string, string>)?.['x-store']
			return new Response(JSON.stringify(body), { status })
		}) as unknown as typeof fetch
	const resolve = (url: unknown) => (typeof url === 'string' && url ? (url.startsWith('/') ? `/backend${url}` : url) : undefined)

	it('maps every category with a picture, sub-categories and deeper included, through the resolver', async () => {
		const seen: { url?: string; store?: string } = {}
		const own = await ownCategoryPictures('https://engine.test/', 'all-in-one-store', resolve, fetchOf(200, tree, seen))
		expect(Object.fromEntries(own)).toEqual({
			grocery: '/backend/media/stores/s1/grocery.webp',
			rice: '/backend/media/stores/s1/rice.webp',
			basmati: 'https://cdn.test/basmati.jpg'
		})
		expect(seen.url).toBe('https://engine.test/api/categories?limit=500')
		expect(seen.store).toBe('all-in-one-store')
	})

	it('gives nothing, rather than failing the page, when the engine refuses or errors', async () => {
		expect((await ownCategoryPictures('https://engine.test', 's', resolve, fetchOf(500, {}))).size).toBe(0)
		const broken = (async () => {
			throw new Error('down')
		}) as unknown as typeof fetch
		expect((await ownCategoryPictures('https://engine.test', 's', resolve, broken)).size).toBe(0)
	})
})
