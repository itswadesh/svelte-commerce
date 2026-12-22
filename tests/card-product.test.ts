import { describe, expect, it } from 'vitest'
import { cardProduct, cardProducts, slimLayout } from '../src/lib/product/card-product'
import { cardVariant } from '../src/lib/product/stock'
import { lookBuy } from '../src/lib/composer/look-buy'
import { productChoices, productColours } from '../src/lib/product/colour'

// One store's home page was 822 KB, 600 KB of it whole products in the page data: every variant's
// SKU, barcode, weight, pictures and metadata, for cards that read a handful of fields.

const variant = (id: string, extra: Record<string, unknown> = {}) => ({
	id,
	productId: 'p1',
	title: `Size ${id}`,
	sku: `SKU-${id}`,
	barcode: '890000000',
	price: 999,
	mrp: 1999,
	stock: 3,
	manageInventory: true,
	allowBackorder: false,
	shipsFrom: 'Delhi',
	minQuantity: 1,
	quantityPriced: false,
	active: true,
	weight: 200,
	weightUnit: 'g',
	length: 10,
	width: 10,
	height: 2,
	images: ['/a.jpg', '/b.jpg'],
	img: '/a.jpg',
	image: '/a.jpg',
	thumbnail: '/a-t.jpg',
	options: [{ optionId: 'o1', value: id, id: 'ov1', extra: 'x' }],
	metadata: { note: 'long text' },
	manufactured: '2026-01-01',
	expires: null,
	packs: [],
	...extra
})

const product = (extra: Record<string, unknown> = {}) => ({
	id: 'p1',
	slug: 'night-suit',
	title: 'Night suit',
	name: 'Night suit',
	currency: 'INR',
	price: 999,
	mrp: 1999,
	thumbnail: '/t.jpg',
	images: '/a.jpg,/b.jpg',
	imageList: ['/a.jpg', '/b.jpg'],
	imageAlts: { '/a.jpg': 'Front' },
	description: '<p>'.padEnd(5000, 'x'),
	sizeChart: { unit: 'in', columns: [], rows: [] },
	sections: [{ title: 'Care' }],
	quantityPrices: [],
	categoryHierarchy: [{ id: 'c1' }],
	collections: [{ id: 'k1' }],
	keywords: 'a,b',
	metaTitle: 'x',
	metaDescription: 'y',
	barcode: null,
	stock: 9,
	hasStock: true,
	manageInventory: true,
	allowBackorder: false,
	designable: false,
	manufactured: '2026-01-01',
	expires: '2027-01-01',
	metadata: { badge: 'New' },
	highlights: ['Soft cotton'],
	productTags: 'cotton',
	category: { name: 'Nightwear' },
	vendor: { businessName: 'Acme' },
	rating: 4.5,
	ratingCount: 12,
	options: [
		{ id: 'o1', name: 'Size', values: [{ id: 'ov1', value: 'S' }, { id: 'ov2', value: 'M' }] },
		{ id: 'o2', name: 'Colour', values: [{ id: 'ov3', value: 'Red' }, { id: 'ov4', value: 'Blue' }] }
	],
	variants: [variant('S'), variant('M', { stock: 0 })],
	...extra
})

describe('cardProduct', () => {
	it('drops the product-page-only fields and keeps what a card reads', () => {
		const card = cardProduct(product()) as Record<string, any>
		for (const k of ['description', 'sizeChart', 'sections', 'quantityPrices', 'categoryHierarchy', 'collections', 'keywords', 'metaTitle', 'metaDescription', 'barcode'])
			expect(card).not.toHaveProperty(k)
		for (const k of ['id', 'slug', 'title', 'price', 'mrp', 'thumbnail', 'images', 'imageList', 'imageAlts', 'stock', 'hasStock', 'designable', 'manufactured', 'expires', 'metadata', 'highlights', 'productTags', 'category', 'vendor', 'rating', 'ratingCount', 'options'])
			expect(card).toHaveProperty(k)
	})

	it('cuts each variant to what the card, a look and a pack chip read', () => {
		const card = cardProduct(product()) as Record<string, any>
		expect(card.variants[0]).toEqual({
			id: 'S',
			title: 'Size S',
			price: 999,
			mrp: 1999,
			stock: 3,
			manageInventory: true,
			allowBackorder: false,
			active: true,
			image: '/a.jpg',
			options: [{ optionId: 'o1', value: 'S' }]
		})
	})

	it('keeps a members-only null price null, on the product and its variants (D449)', () => {
		const card = cardProduct(product({ price: null, mrp: null, variants: [variant('S', { price: null, mrp: null })] })) as Record<string, any>
		expect(card.price).toBeNull()
		expect(card.mrp).toBeNull()
		expect(card.variants[0].price).toBeNull()
	})

	it('gives the same answers to the card helpers as the whole product', () => {
		const whole = product({ variants: [variant('S', { stock: 0 }), variant('M'), variant('L', { active: false })] })
		const card = cardProduct(whole) as any
		expect(cardVariant(card).outOfStock).toBe(cardVariant(whole).outOfStock)
		expect(cardVariant(card).variant?.id).toBe('M')
		expect(productChoices(card)).toBe(productChoices(whole))
		expect(productColours(card)).toEqual(productColours(whole))
		const look = lookBuy(card)
		const lookWhole = lookBuy(whole)
		expect(look.choices).toEqual(lookWhole.choices)
		expect(look.soldOut).toBe(lookWhole.soldOut)
	})

	it('shrinks the payload', () => {
		const whole = product({ variants: Array.from({ length: 20 }, (_, i) => variant(String(i))) })
		expect(JSON.stringify(cardProduct(whole)).length).toBeLessThan(JSON.stringify(whole).length / 2)
	})

	it('leaves a product without variants, and anything that is not a product, alone', () => {
		const { variants: _, ...bare } = product()
		expect(cardProduct(bare)).not.toHaveProperty('variants')
		expect(cardProduct(null)).toBeNull()
		expect(cardProducts(undefined)).toBeUndefined()
		expect(cardProducts([null, 'x'] as unknown[])).toEqual([null, 'x'])
	})

	it('does not change the product it was given', () => {
		const whole = product()
		cardProduct(whole)
		expect(whole.description).toBeDefined()
		expect(whole.variants[0].sku).toBe('SKU-S')
	})
})

describe('slimLayout', () => {
	it('slims product grids and looks, and leaves shoppable videos and other sections whole', () => {
		const layout = {
			preview: false,
			sections: [
				{ id: 'a', type: 'product-grid', settings: {}, products: [product()] },
				{ id: 'b', type: 'shop-the-look', settings: {}, products: [product()] },
				{ id: 'c', type: 'shoppable-videos', settings: {}, products: [product()] },
				{ id: 'd', type: 'rich-text', settings: { body: 'hi' } }
			]
		}
		const slim = slimLayout(layout) as any
		expect(slim.preview).toBe(false)
		expect(slim.sections[0].products[0]).not.toHaveProperty('description')
		expect(slim.sections[1].products[0].variants[0]).not.toHaveProperty('sku')
		expect(slim.sections[2].products[0]).toHaveProperty('description')
		expect(slim.sections[3]).toBe(layout.sections[3])
	})

	it('passes a missing layout through', () => {
		expect(slimLayout(null)).toBeNull()
		expect(slimLayout(undefined)).toBeUndefined()
	})
})
