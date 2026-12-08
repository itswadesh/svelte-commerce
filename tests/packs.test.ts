import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/svelte'
import { chosenPack, packChoice, packLineLabel, packsLeft, packsOf } from '../src/lib/product/packs.svelte'
import LinePack from '$lib/components/cart/line-pack.svelte'
import PackPicker from '../src/routes/(www)/products/[slug]/components/pack-picker.svelte'

// Buying by the box or carton (GoCommerce D485): the picker, and what a bag or order line says.

const box = { id: '5', name: 'Box of 12', units: 12, price: 270, available: 3, inStock: true }
const carton = { id: '6', name: 'Carton of 48', units: 48, price: 1000, available: 0, inStock: false }
const variant: any = { id: '11', price: 25, stock: 40, manageInventory: true, packs: [box, carton] }

const productState: any = { selectedVariant: variant }
vi.mock('$lib/core/composables/index.js', () => ({ useProductState: () => productState }))
vi.mock('$app/state', () => ({
	page: { data: { product: { id: 'p1', options: [], variants: [] }, store: { currency: { code: 'INR' } } }, url: new URL('http://shop.test/') }
}))

beforeEach(() => {
	packChoice.productId = ''
	packChoice.packId = ''
	productState.selectedVariant = variant
})

describe('pack helpers', () => {
	it('reads a variant’s packs, and none from one without', () => {
		expect(packsOf(variant)).toHaveLength(2)
		expect(packsOf({ id: '1' } as any)).toEqual([])
		expect(packsOf(null)).toEqual([])
	})

	it('keeps a chosen pack only on its own product and a variant that has it', () => {
		packChoice.productId = 'p1'
		packChoice.packId = '5'
		expect(chosenPack('p1', variant)?.name).toBe('Box of 12')
		expect(chosenPack('p2', variant)).toBeNull()
		expect(chosenPack('p1', { packs: [carton] })).toBeNull()
	})

	it('says how many packs are left only when few are, and never for untracked stock', () => {
		expect(packsLeft(box, variant, 5)).toBe(3)
		expect(packsLeft(box, variant, 2)).toBe(0)
		expect(packsLeft(carton, variant, 5)).toBe(0)
		expect(packsLeft(box, { manageInventory: false }, 5)).toBe(0)
		expect(packsLeft(box, { allowBackorder: true }, 5)).toBe(0)
	})

	it('labels a pack line with its packs and units, and a single line with nothing', () => {
		expect(packLineLabel({ qty: 2, packName: 'Box of 12', packUnits: 12 })).toBe('2 × Box of 12 (24 units)')
		expect(packLineLabel({ qty: 1, packName: 'Carton', packUnits: null })).toBe('1 × Carton')
		expect(packLineLabel({ qty: 3, packName: null })).toBe('')
		expect(packLineLabel(null)).toBe('')
	})
})

describe('LinePack', () => {
	it('draws the label for a pack line and nothing for a single', () => {
		const { unmount } = render(LinePack, { props: { line: { qty: 2, packName: 'Box of 12', packUnits: 12 } } })
		expect(screen.getByTestId('line-pack')).toHaveTextContent('2 × Box of 12 (24 units)')
		unmount()
		render(LinePack, { props: { line: { qty: 2 } } })
		expect(screen.queryByTestId('line-pack')).toBeNull()
	})
})

describe('PackPicker', () => {
	it('offers Single and each pack as labelled radios, with a sold-out one disabled', async () => {
		render(PackPicker)
		expect(screen.getByRole('group', { name: 'Buy as' })).toBeInTheDocument()
		const single = screen.getByRole('radio', { name: /Single/ })
		const boxRadio = screen.getByRole('radio', { name: /Box of 12/ })
		const cartonRadio = screen.getByRole('radio', { name: /Carton of 48/ })
		expect(single).toBeChecked()
		expect(cartonRadio).toBeDisabled()
		expect(cartonRadio.closest('label')).toHaveTextContent('sold out')
		expect(boxRadio.closest('label')).toHaveTextContent('3 left')
		expect(boxRadio.closest('label')).toHaveTextContent('270')

		await fireEvent.click(boxRadio)
		expect(packChoice).toEqual({ productId: 'p1', packId: '5' })
		expect(boxRadio).toBeChecked()
	})

	it('draws nothing for a variant with no packs', () => {
		productState.selectedVariant = { id: '12', price: 25 }
		render(PackPicker)
		expect(screen.queryByTestId('pack-picker')).toBeNull()
	})
})
