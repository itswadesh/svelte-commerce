import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { page } from '$app/state'

vi.mock('@misiki/kitcommerce-core/utils', () => import('../node_modules/@misiki/kitcommerce-core/dist/utils/image-cdn.js'))

const { default: PicturePreload } = await import('$lib/composer/PicturePreload.svelte')

const cdn = { imageCdn: { active: true, provider: 'cloudflare', url: 'https://img.example/images/s1' } }
const links = () => [...document.head.querySelectorAll('link[rel="preload"][as="image"]')] as HTMLLinkElement[]

afterEach(() => {
	cleanup()
	document.head.innerHTML = ''
})

describe('PicturePreload', () => {
	it('preloads the phone picture for phones and the wide one for the rest', () => {
		page.data = { store: { plugins: cdn } }
		render(PicturePreload, { image: 'https://shop.example/media/wide.png', mobileImage: 'https://shop.example/media/tall.png', sizes: '100vw' })
		const [phone, wide] = links()
		expect(phone.getAttribute('media')).toBe('(max-width: 767px)')
		expect(phone.getAttribute('imagesrcset')).toContain('width=480,quality=80,format=auto/media/tall.png 480w')
		expect(phone.getAttribute('fetchpriority')).toBe('high')
		expect(wide.getAttribute('media')).toBe('(min-width: 768px)')
		expect(wide.getAttribute('imagesrcset')).toContain('/media/wide.png 1920w')
	})

	it('preloads one picture for every screen when there is no phone picture', () => {
		page.data = {}
		render(PicturePreload, { image: 'https://shop.example/media/wide.webp', sizes: '(min-width: 768px) 50vw, 100vw' })
		expect(links()).toHaveLength(1)
		expect(links()[0].getAttribute('href')).toBe('https://shop.example/media/wide.webp')
		expect(links()[0].hasAttribute('media')).toBe(false)
	})
})
