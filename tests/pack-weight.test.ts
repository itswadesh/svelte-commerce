import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/svelte'
import { packChoice, packWeight } from '../src/lib/product/packs.svelte'
import ProductSpecifications from '../src/routes/(www)/products/[slug]/components/product-specifications.svelte'

// A pack size carries its own weight (GoCommerce migration 0273, connector 0.127.0): the store's own
// figure, or units × the single's. Picking "Pack of 12" of a 34 g biscuit read "Weight 34 g" until the
// specifications row read it.

const box = { id: '10', name: 'Pack of 12', units: 12, price: 0, available: 2, inStock: true, weightGrams: 413, ownWeight: true }
const carton = { id: '11', name: 'Carton of 48', units: 48, price: 0, available: 1, inStock: true, weightGrams: null }
const variant: any = { id: '21', sku: 'BISC-1', weight: '34', weightUnit: 'g', packs: [box, carton] }

const productState: any = { selectedVariant: variant }
vi.mock('$lib/core/composables/index.js', () => ({ useProductState: () => productState }))
vi.mock('$lib/core/stores/index.js', () => ({ getSettingState: () => ({ selectedStore: {} }) }))
vi.mock('$app/state', () => ({
	page: { data: { product: { id: 'p1', attributes: [] }, store: {} }, url: new URL('http://shop.test/') }
}))

beforeEach(() => {
	packChoice.productId = ''
	packChoice.packId = ''
})

describe('packWeight', () => {
	it('is the pack’s own grams once it has them', () => {
		expect(packWeight(box, '34', 'g')).toEqual({ weight: '413', unit: 'g' })
	})
	it('reads in kilograms when the single is weighed in kilograms', () => {
		expect(packWeight({ ...box, weightGrams: 12500 }, '1.5', 'kg')).toEqual({ weight: '12.5', unit: 'kg' })
	})
	it('is a bottle pack’s weight in grams, not a volume', () => {
		expect(packWeight({ ...box, weightGrams: 6200 }, '500', 'ml')).toEqual({ weight: '6200', unit: 'g' })
	})
	it('falls back to the variant’s for no pack, or a pack with no weight', () => {
		expect(packWeight(null, '34', 'g')).toEqual({ weight: '34', unit: 'g' })
		expect(packWeight(carton, '34', 'g')).toEqual({ weight: '34', unit: 'g' })
		expect(packWeight({ ...box, weightGrams: 0 }, '34', 'g')).toEqual({ weight: '34', unit: 'g' })
	})
	it('shows no unitless weight', () => {
		expect(packWeight(null, '34', '')).toEqual({ weight: '', unit: '' })
	})
})

describe('Product specifications weight', () => {
	it('shows the single’s weight while Single is chosen', () => {
		render(ProductSpecifications)
		expect(screen.getByTestId('spec-weight').textContent).toBe('34 g')
	})

	it('shows the chosen pack’s own weight', () => {
		packChoice.productId = 'p1'
		packChoice.packId = '10'
		render(ProductSpecifications)
		expect(screen.getByTestId('spec-weight').textContent).toBe('413 g')
	})

	it('falls back to the single’s weight for a pack with none', () => {
		packChoice.productId = 'p1'
		packChoice.packId = '11'
		render(ProductSpecifications)
		expect(screen.getByTestId('spec-weight').textContent).toBe('34 g')
	})
})
