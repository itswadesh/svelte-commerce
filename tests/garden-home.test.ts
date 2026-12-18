import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/svelte'
import { gardenCategories, gardenHome, gardenIcon } from '$lib/theme/garden-bazaar/garden-home.js'
import { menuLinks, primaryLinks } from '$lib/theme/garden-bazaar/garden.js'
import type { ComposerSection } from '$lib/composer/helpers.js'

const state = vi.hoisted(() => ({ page: { data: {} as Record<string, any>, url: new URL('http://shop.test/') } }))
vi.mock('$app/state', () => state)

// Anything that only Gamla Bazaar's hand-written home page used to carry.
const GAMLA = /gamla|\/gb-|planter|pexels|Give green a home|Pack sizes|Shop by Size|Featured Planters|besttrader|cdn\.shopify|store_01M9X3/i

const section = (type: string, settings: Record<string, unknown>, extra: Partial<ComposerSection> = {}): ComposerSection => ({
	id: `${type}-${Math.random()}`,
	type,
	settings,
	...extra
})
const product = (id: number, title: string) => ({
	id: String(id),
	slug: `p-${id}`,
	title,
	price: 100,
	mrp: 100,
	image: `/media/p${id}.jpg`,
	variants: []
})

const kurtaStore: ComposerSection[] = [
	section('slideshow', {
		slides: [
			{
				image: '/media/hero1.jpg',
				mobile_image: '/media/hero1m.jpg',
				heading: 'Winter kurtas',
				text: 'Warm cotton for cold mornings.',
				button_text: 'Shop kurtas',
				button_link: '/kurtas'
			},
			{ image: '/media/hero2.jpg', heading: 'Festive sarees', button_text: 'Shop sarees', button_link: '/sarees' }
		]
	}),
	section('multi-column', {
		items: [
			{ heading: 'Size guide', text: 'Find your fit.', link: '/pages/size-guide' },
			{ heading: 'Contact us', text: 'We reply in a day.', link: '/contact-us' }
		]
	}),
	section('bento-grid', { heading: 'Our categories', items: [{ heading: 'Kurtas', image: '/media/k.jpg', link: '/kurtas' }] }),
	section('video', { heading: 'How we weave', caption: 'From loom to you.', video_file: '/media/weave.mp4', poster: '/media/weave.jpg' }),
	section('slideshow', {
		heading: 'Shop by price',
		subtitle: 'Something for every budget.',
		slides: [{ image: '/media/b1.jpg', heading: 'Under ₹999', button_text: 'Shop now', button_link: '/products?priceTo=999' }]
	}),
	section('product-grid', { heading: 'Bestsellers' }, { products: [product(1, 'Cotton Kurta'), product(2, 'Silk Saree')] }),
	section(
		'product-grid',
		{ heading: 'New in', view_all_link: '/products?sort=new', view_all_text: 'See everything' },
		{ products: [product(3, 'Linen Shirt')] }
	),
	section('benefits', { items: [{ title: 'Free shipping', body: 'Over ₹999', icon: 'truck' }] }),
	section(
		'collection-list',
		{ heading: 'Collections', subtitle: 'Picked for you' },
		{ collections: [{ id: 'c1', title: 'Wedding', link: '/collections/wedding', image: '/media/w.jpg' }] }
	),
	section('multi-column', {
		heading: 'Shop by occasion',
		items: [{ heading: 'Office', image: '/media/o.jpg', link: '/office', link_text: 'Explore' }]
	})
]
const kurtaCategories = [
	{ name: 'Kurtas', slug: 'kurtas', link: '/kurtas', thumbnail: '/media/k.jpg', description: 'Everyday cotton' },
	{ name: 'Sarees', slug: 'sarees', link: '/sarees' },
	{ name: 'Sarees again', slug: 'sarees', link: '/sarees' },
	{ name: '', slug: 'nameless' }
]

describe('the Garden Bazaar home page reads the store’s own data', () => {
	it('fills each part from the section that feeds it', () => {
		const view = gardenHome(kurtaStore, kurtaCategories)
		expect(view.categories.map((c) => [c.name, c.href])).toEqual([
			['Kurtas', '/kurtas'],
			['Sarees', '/sarees']
		])
		expect(view.slides.map((s) => [s.heading, s.buttonText, s.href, s.mobileImage])).toEqual([
			['Winter kurtas', 'Shop kurtas', '/kurtas', '/media/hero1m.jpg'],
			['Festive sarees', 'Shop sarees', '/sarees', '/media/hero2.jpg']
		])
		expect(view.shortcuts.map((t) => [t.title, t.text, t.href, t.icon])).toEqual([
			['Size guide', 'Find your fit.', '/pages/size-guide', 'box'],
			['Contact us', 'We reply in a day.', '/contact-us', 'help']
		])
		expect(view.ranges.map((c) => [c.name, c.description])).toEqual([
			['Kurtas', 'Everyday cotton'],
			['Sarees', '']
		])
		expect(view.guides.map((g) => [g.title, g.text])).toEqual([['Free shipping', 'Over ₹999']])
		expect(view.videos).toEqual([
			{ title: 'How we weave', caption: 'From loom to you.', src: '/media/weave.mp4', poster: '/media/weave.jpg', credit: null }
		])
		expect(view.categoryRail).toMatchObject({ title: 'Our categories', items: [{ title: 'Kurtas', href: '/kurtas', image: '/media/k.jpg' }] })
		expect(view.collections).toMatchObject({
			title: 'Collections',
			subtitle: 'Picked for you',
			items: [{ title: 'Wedding', href: '/collections/wedding' }]
		})
		expect(view.budget).toMatchObject({
			title: 'Shop by price',
			subtitle: 'Something for every budget.',
			items: [{ title: 'Under ₹999', cta: 'Shop now', href: '/products?priceTo=999' }]
		})
		expect(view.featured?.title).toBe('Bestsellers')
		expect(view.featured?.products.map((p) => p.title)).toEqual(['Cotton Kurta', 'Silk Saree'])
		expect(view.catalogue).toMatchObject({ title: 'New in', link: '/products?sort=new', linkText: 'See everything' })
		expect(view.catalogue?.products.map((p) => p.title)).toEqual(['Linen Shirt'])
		expect(view.spaces).toMatchObject({ title: 'Shop by occasion', items: [{ title: 'Office', cta: 'Explore', href: '/office' }] })
	})

	it('leaves out every part a store has not filled, with nothing in its place', () => {
		const view = gardenHome([], [])
		expect(view).toEqual({
			categories: [],
			slides: [],
			shortcuts: [],
			ranges: [],
			guides: [],
			videos: [],
			categoryRail: null,
			collections: null,
			budget: null,
			featured: null,
			catalogue: null,
			spaces: null
		})
		expect(gardenHome(null, null)).toEqual(view)
	})

	it('takes Shop by Category from the categories with a picture when no bento grid is composed', () => {
		const view = gardenHome([], kurtaCategories)
		expect(view.categoryRail).toMatchObject({ title: 'Shop by Category', items: [{ title: 'Kurtas', href: '/kurtas', image: '/media/k.jpg' }] })
	})

	it('never links to an unsafe address and skips a video that is only an embed', () => {
		const view = gardenHome(
			[
				section('slideshow', {
					slides: [{ image: 'javascript:alert(1)' }, { image: '/media/ok.jpg', button_link: 'javascript:alert(1)', button_text: 'Go' }]
				}),
				section('video', { heading: 'Embed only', video_url: 'https://youtu.be/dQw4w9WgXcQ' }),
				section('video', { heading: 'File and page', video_file: '/media/a.mp4', video_url: 'https://youtu.be/dQw4w9WgXcQ' })
			],
			[{ name: 'Bad', link: 'javascript:alert(1)' }]
		)
		expect(view.slides).toEqual([{ image: '/media/ok.jpg', mobileImage: '/media/ok.jpg', heading: '', text: '', buttonText: 'Go', href: '' }])
		expect(view.categories).toEqual([])
		expect(view.videos.map((v) => [v.title, v.credit?.label])).toEqual([['File and page', 'YouTube']])
	})

	it('shows the products again in the catalogue when the store has one grid', () => {
		const view = gardenHome([section('product-grid', {}, { products: [product(1, 'A'), product(1, 'A'), product(2, 'B')] })])
		expect(view.featured?.title).toBe('')
		expect(view.catalogue?.products.map((p) => p.id)).toEqual(['1', '2'])
	})

	it('picks an icon from the words in a name', () => {
		expect(
			[
				'Hanging Pots',
				'Railing Planters',
				'Indoor Planters',
				'Outdoor Planters',
				'Planters with Trays',
				'Star Planters',
				'Deluxe Pots',
				'Pack sizes'
			].map((n) => gardenIcon(n))
		).toEqual(['hanging', 'leaf', 'house', 'sun', 'tray', 'sprout', 'pot', 'box'])
		expect(gardenIcon('Planter help', '/contact-us')).toBe('help')
		expect(gardenCategories([{ title: 'Only a title', slug: 'a b' }])).toMatchObject([{ name: 'Only a title', href: '/a%20b' }])
	})
})

describe('the Garden Bazaar header links', () => {
	it("add the store's header menu, once each", () => {
		const store = {
			menu: [
				{
					menuId: 'header',
					items: [
						{ name: 'Kurtas', link: '/kurtas' },
						{ name: 'Contact', link: '/contact-us' },
						{ name: 'Bad', link: 'javascript:x' }
					]
				}
			]
		}
		expect(menuLinks(store, 'header')).toEqual([
			{ name: 'Kurtas', href: '/kurtas' },
			{ name: 'Contact', href: '/contact-us' }
		])
		expect(primaryLinks(store).map((l) => l.name)).toEqual(['Shop by Category', 'Kurtas', 'Contact', 'New Arrivals'])
		expect(primaryLinks({}).map((l) => l.name)).toEqual(['Shop by Category', 'New Arrivals', 'Contact Us'])
	})
})

describe('the rendered Garden Bazaar home page', () => {
	it("draws another store's content and nothing of Gamla Bazaar", async () => {
		state.page.data = { store: { name: 'Kurta House' } }
		const { default: GardenHome } = await import('../src/lib/theme/garden-bazaar/GardenHome.svelte')
		const { container } = render(GardenHome, { sections: kurtaStore, categories: kurtaCategories })
		const html = container.innerHTML
		for (const words of [
			'Winter kurtas',
			'Shop kurtas',
			'Size guide',
			'Free shipping',
			'How we weave',
			'Our categories',
			'Collections',
			'Shop by price',
			'Bestsellers',
			'New in',
			'See everything',
			'Shop by occasion',
			'Cotton Kurta'
		]) {
			expect(html).toContain(words)
		}
		expect(html).toContain('href="/kurtas"')
		expect(html).not.toMatch(GAMLA)
		expect(container.querySelectorAll('h1')).toHaveLength(1)
	})

	it('draws no part at all for a store with nothing set', async () => {
		state.page.data = { store: {} }
		const { default: GardenHome } = await import('../src/lib/theme/garden-bazaar/GardenHome.svelte')
		const { container } = render(GardenHome, { sections: [], categories: [] })
		expect(container.innerHTML).not.toMatch(GAMLA)
		expect(container.querySelectorAll('section,aside,.greenBand,img,video')).toHaveLength(0)
		expect(container.querySelectorAll('h1')).toHaveLength(1)
	})
})
