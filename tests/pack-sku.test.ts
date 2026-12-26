import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/svelte'
import { packChoice, packSku } from '../src/lib/product/packs.svelte'
import ProductSpecifications from '../src/routes/(www)/products/[slug]/components/product-specifications.svelte'

// A pack size saved with its own SKU (GoCommerce D485) is the SKU the page shows once it is chosen.

const box = { id: '5', name: 'Pack of 12', units: 12, price: 270, available: 3, inStock: true, sku: 'TEA-12' }
const carton = { id: '6', name: 'Carton of 48', units: 48, price: 1000, available: 1, inStock: true, sku: null }
const variant: any = { id: '11', sku: 'TEA-1', price: 25, packs: [box, carton] }

const productState: any = { selectedVariant: variant }
vi.mock('$lib/core/composables/index.js', () => ({ useProductState: () => productState }))
vi.mock('$lib/core/stores/index.js', () => ({ getSettingState: () => ({ selectedStore: {} }) }))
vi.mock('$app/state', () => ({
	page: { data: { product: { id: 'p1', sku: 'TEA', attributes: [] }, store: {} }, url: new URL('http://shop.test/') }
}))

beforeEach(() => {
	packChoice.productId = ''
	packChoice.packId = ''
})

describe('packSku', () => {
	it('is the pack’s own SKU, else the variant’s', () => {
		expect(packSku(box, 'TEA-1')).toBe('TEA-12')
		expect(packSku({ ...box, sku: '  ' }, 'TEA-1')).toBe('TEA-1')
		expect(packSku(carton, 'TEA-1')).toBe('TEA-1')
		expect(packSku(null, 'TEA-1')).toBe('TEA-1')
		expect(packSku(null, undefined)).toBe('')
	})
})

describe('Product specifications SKU', () => {
	it('shows the variant’s SKU while Single is chosen', () => {
		render(ProductSpecifications)
		expect(screen.getByText('TEA-1')).toBeTruthy()
	})

	it('shows the chosen pack’s own SKU', () => {
		packChoice.productId = 'p1'
		packChoice.packId = '5'
		render(ProductSpecifications)
		expect(screen.getByText('TEA-12')).toBeTruthy()
		expect(screen.queryByText('TEA-1')).toBeNull()
	})

	it('falls back to the variant’s SKU for a pack without one', () => {
		packChoice.productId = 'p1'
		packChoice.packId = '6'
		render(ProductSpecifications)
		expect(screen.getByText('TEA-1')).toBeTruthy()
	})

	it('ignores a pack chosen on another product', () => {
		packChoice.productId = 'p2'
		packChoice.packId = '5'
		render(ProductSpecifications)
		expect(screen.getByText('TEA-1')).toBeTruthy()
	})
})
