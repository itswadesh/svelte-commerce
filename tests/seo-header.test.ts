import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { page } from '$app/state'
import SeoHeader from '$lib/components/seo/seo-header.svelte'

const meta = (key: string) => document.head.querySelector(`meta[property="${key}"], meta[name="${key}"]`)?.getAttribute('content') ?? null

describe('seo-header.svelte', () => {
	afterEach(() => {
		cleanup()
		document.head.innerHTML = ''
	})

	it('tells social networks a product page is a product, with its price and a picture they can fetch', () => {
		page.url = new URL('https://chillish.in/products/kakashi-anime-keychain') as typeof page.url
		page.data = { store: { name: 'Chillish', language: 'en', businessCountry: 'IN' } }
		render(SeoHeader, {
			props: {
				metaTitle: 'Kakashi Anime Keychain | CHILLISH',
				image: '/backend/media/kakashi.png',
				imageAlt: 'Kakashi keychain',
				type: 'product',
				price: 249,
				currency: 'INR',
				availability: 'https://schema.org/InStock'
			}
		})
		expect(meta('og:type')).toBe('product')
		expect(meta('og:image')).toBe('https://chillish.in/backend/media/kakashi.png')
		expect(meta('twitter:image')).toBe('https://chillish.in/backend/media/kakashi.png')
		expect(meta('og:image:alt')).toBe('Kakashi keychain')
		expect(meta('og:locale')).toBe('en_IN')
		expect(meta('product:price:amount')).toBe('249')
		expect(meta('product:price:currency')).toBe('INR')
		expect(meta('product:availability')).toBe('in stock')
		expect(meta('robots')).toBe('max-image-preview:large, max-snippet:-1, max-video-preview:-1')
		expect(meta('keywords')).toBeNull()
	})

	it('keeps an ordinary page a website, with no price, and says noindex when asked', () => {
		page.url = new URL('https://chillish.in/faqs') as typeof page.url
		page.data = { store: { name: 'Chillish', logo: '/backend/media/logo.png' } }
		render(SeoHeader, { props: { metaTitle: 'FAQs', noindex: true } })
		expect(meta('og:type')).toBe('website')
		expect(meta('og:image')).toBe('https://chillish.in/backend/media/logo.png')
		expect(meta('product:price:amount')).toBeNull()
		expect(meta('og:locale')).toBeNull()
		expect(meta('robots')).toBe('noindex, follow')
	})

	it('shares the first listed product on a store with no logo or icon, and nothing where none is listed', () => {
		page.url = new URL('https://demo.example.com/women') as typeof page.url
		page.data = { store: { name: 'Demo', logo: '', favicon: '' }, products: { data: [{ thumbnail: '/backend/media/dress.webp' }] } }
		render(SeoHeader, { props: { metaTitle: 'Women' } })
		expect(meta('og:image')).toBe('https://demo.example.com/backend/media/dress.webp')
		cleanup()
		document.head.innerHTML = ''

		page.url = new URL('https://demo.example.com/') as typeof page.url
		page.data = { store: { name: 'Demo', favicon: '/backend/media/icon.png' }, featuredProducts: [{ thumbnail: '/backend/media/dress.webp' }] }
		render(SeoHeader, { props: { metaTitle: 'Demo' } })
		expect(meta('og:image')).toBe('https://demo.example.com/backend/media/icon.png')
		cleanup()
		document.head.innerHTML = ''

		page.url = new URL('https://demo.example.com/faqs') as typeof page.url
		page.data = { store: { name: 'Demo' } }
		render(SeoHeader, { props: { metaTitle: 'FAQs' } })
		expect(meta('og:image')).toBeNull()
	})

	it('writes no description rather than the bare store name', () => {
		page.url = new URL('https://demo.example.com/') as typeof page.url
		page.data = { store: { name: 'Demo' } }
		render(SeoHeader, { props: { metaTitle: 'Demo' } })
		expect(meta('description')).toBeNull()
		expect(meta('og:description')).toBeNull()
		expect(meta('twitter:description')).toBeNull()
	})

	it('describes a page with none of its own by its title and store', () => {
		page.url = new URL('https://demo.example.com/collections/sarees') as typeof page.url
		page.data = { store: { name: 'Demo', description: '<p>Clothes for women &amp; men.</p>' } }
		render(SeoHeader, { props: { metaTitle: 'Sarees | Demo' } })
		expect(meta('description')).toBe('Sarees from Demo.')
	})

	it("falls back to the store's own description on a page titled as the store", () => {
		page.url = new URL('https://demo.example.com/') as typeof page.url
		page.data = { store: { name: 'Demo', description: '<p>Clothes for women &amp; men.</p>' } }
		render(SeoHeader, { props: { metaTitle: 'Demo' } })
		expect(meta('description')).toContain('Clothes for women')
	})
})
