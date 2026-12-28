import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/svelte'
import { packBarcode, packChoice } from '../src/lib/product/packs.svelte'
import ProductSpecifications from '../src/routes/(www)/products/[slug]/components/product-specifications.svelte'

// A pack size saved with its own barcode (GoCommerce D485, connector 0.125.0) is the barcode the
// page shows once it is chosen. A merchant saw "Pack of 12" keep showing the single's.

const box = { id: '5', name: 'Pack of 12', units: 12, price: 270, available: 3, inStock: true, sku: 'BIS-12', barcode: '8901063370128' }
const carton = { id: '6', name: 'Carton of 48', units: 48, price: 1000, available: 1, inStock: true, sku: null, barcode: null }
const variant: any = { id: '11', sku: 'BIS-1', barcode: '8901063370050', price: 25, packs: [box, carton] }

const productState: any = { selectedVariant: variant }
vi.mock('$lib/core/composables/index.js', () => ({ useProductState: () => productState }))
vi.mock('$lib/core/stores/index.js', () => ({ getSettingState: () => ({ selectedStore: {} }) }))
vi.mock('$app/state', () => ({
	page: { data: { product: { id: 'p1', sku: 'BIS', attributes: [] }, store: {} }, url: new URL('http://shop.test/') }
}))

beforeEach(() => {
	packChoice.productId = ''
	packChoice.packId = ''
})

describe('packBarcode', () => {
	it('is the pack’s own barcode, else the variant’s', () => {
		expect(packBarcode(box, '8901063370050')).toBe('8901063370128')
		expect(packBarcode({ ...box, barcode: ' ' }, '8901063370050')).toBe('8901063370050')
		expect(packBarcode(carton, '8901063370050')).toBe('8901063370050')
		expect(packBarcode({ ...box, barcode: undefined }, '8901063370050')).toBe('8901063370050')
		expect(packBarcode(null, '8901063370050')).toBe('8901063370050')
		expect(packBarcode(null, undefined)).toBe('')
	})
})

describe('Product specifications barcode', () => {
	it('shows the variant’s barcode while Single is chosen', () => {
		render(ProductSpecifications)
		expect(screen.getByText('8901063370050')).toBeTruthy()
		expect(screen.queryByText('8901063370128')).toBeNull()
	})

	it('shows the chosen pack’s own barcode, not the single’s', () => {
		packChoice.productId = 'p1'
		packChoice.packId = '5'
		render(ProductSpecifications)
		expect(screen.getByText('8901063370128')).toBeTruthy()
		expect(screen.queryByText('8901063370050')).toBeNull()
	})

	it('falls back to the variant’s barcode for a pack without one', () => {
		packChoice.productId = 'p1'
		packChoice.packId = '6'
		render(ProductSpecifications)
		expect(screen.getByText('8901063370050')).toBeTruthy()
	})

	it('ignores a pack chosen on another product', () => {
		packChoice.productId = 'p2'
		packChoice.packId = '5'
		render(ProductSpecifications)
		expect(screen.getByText('8901063370050')).toBeTruthy()
	})
})
