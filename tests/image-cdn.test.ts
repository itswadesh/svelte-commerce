import { describe, it, expect, vi } from 'vitest'
import { getImageCDNUrl } from '$lib/core/utils/image-cdn'

const { store } = vi.hoisted(() => ({ store: { plugins: {} as Record<string, unknown> } }))
vi.mock('$app/state', () => ({ page: { data: { store } } }))
vi.mock('$lib/core/connectors/init', () => ({ activeBackendProxy: () => ({ path: '/backend', apiUrl: 'https://engine.test' }) }))

const cdn = { provider: 'cloudflare', url: 'https://engine.test/images/store_1', active: true }

describe('getImageCDNUrl', () => {
	it('resizes an upload the connector hands over through its proxy mount', () => {
		store.plugins.imageCdn = cdn
		expect(getImageCDNUrl('/backend/media/stores/store_1/logo.png', 400, 0)).toBe(
			'https://engine.test/images/store_1/cdn-cgi/image/width=400,quality=80,format=auto/media/stores/store_1/logo.png'
		)
		expect(getImageCDNUrl('/backend/sample-media/2/kurta.JPG', 320, 0)).toContain('/cdn-cgi/image/width=320,')
	})

	it('leaves what the engine would only redirect or 404 alone', () => {
		store.plugins.imageCdn = cdn
		for (const src of ['/backend/media/stores/store_1/a.avif', '/backend/x/layouts/starter/1/hero.png', '/static/logo.png'])
			expect(getImageCDNUrl(src, 320, 0)).toBe(src)
	})

	it('hands the address back unchanged when the store has no CDN', () => {
		store.plugins.imageCdn = undefined
		expect(getImageCDNUrl('/backend/media/stores/store_1/logo.png', 400, 0)).toBe('/backend/media/stores/store_1/logo.png')
	})

	it('still resizes an absolute address', () => {
		store.plugins.imageCdn = cdn
		expect(getImageCDNUrl('https://cdn.example/p/photo', 640, 0)).toBe(
			'https://engine.test/images/store_1/cdn-cgi/image/width=640,quality=80,format=auto/p/photo'
		)
	})
})
