import { describe, expect, it } from 'vitest'
import {
	MAX_QTY,
	lineFloor,
	lineMinLabel,
	minQtyOf,
	mixTotal,
	mixVariants,
	packMinOf,
	parseQty,
	selectionMin,
	typedStep,
	variantCap,
	variantMinOf
} from '../src/lib/utils/qty'

describe('parseQty', () => {
	it('takes a whole number from 1 up', () => {
		expect(parseQty('15')).toBe(15)
		expect(parseQty(' 50 ')).toBe(50)
		expect(parseQty('007')).toBe(7)
		expect(parseQty(String(MAX_QTY))).toBe(MAX_QTY)
	})
	it('refuses zero, negatives, decimals, words and too many', () => {
		for (const raw of ['', '0', '-2', '1.5', '2e1', 'ten', '1 0', String(MAX_QTY + 1)]) expect(parseQty(raw)).toBeNull()
	})
})

describe('minQtyOf and lineFloor (D436)', () => {
	it('reads a minimum of 2 or more, and 1 for anything else', () => {
		expect(minQtyOf({ minQuantity: 5 })).toBe(5)
		for (const raw of [undefined, null, 1, 0, 2.5, 'ten']) expect(minQtyOf({ minQuantity: raw })).toBe(1)
		expect(minQtyOf(null)).toBe(1)
	})
	it('lets a line go as low as the rest of its product allows', () => {
		const a = { id: 'a', productId: 'p', qty: 6, minQuantity: 10 }
		const b = { id: 'b', productId: 'p', qty: 4, minQuantity: 10 }
		const other = { id: 'c', productId: 'q', qty: 9, minQuantity: 1 }
		expect(lineFloor(a, [a, other])).toBe(10)
		expect(lineFloor(a, [a, b, other])).toBe(6)
		expect(lineFloor({ ...a, qty: 20 }, [{ ...a, qty: 20 }, { ...b, qty: 20 }])).toBe(1)
		expect(lineFloor(other, [a, other])).toBe(1)
	})
})

describe('mixVariants, variantCap and mixTotal (D554)', () => {
	const rose = { id: '1', title: 'Rose', active: true, stock: 4, manageInventory: true, allowBackorder: false }
	const sandal = { id: '2', title: 'Sandal', active: true, stock: 0, manageInventory: true, allowBackorder: false }
	it('sells a mix only when the store said so, with a minimum and two live variants', () => {
		expect(mixVariants({ minQuantity: 2, minQuantityMixed: true, variants: [rose, sandal] })).toEqual([rose, sandal])
		expect(mixVariants({ minQuantity: 2, minQuantityMixed: false, variants: [rose, sandal] })).toEqual([])
		expect(mixVariants({ minQuantity: 1, minQuantityMixed: true, variants: [rose, sandal] })).toEqual([])
		expect(mixVariants({ minQuantity: 2, minQuantityMixed: true, variants: [rose, { ...sandal, active: false }] })).toEqual([])
		expect(mixVariants(null)).toEqual([])
	})
	it('caps a stepper at the stock, unless the variant is untracked or sold past zero', () => {
		expect(variantCap(rose)).toBe(4)
		expect(variantCap(sandal)).toBe(0)
		expect(variantCap({ ...sandal, allowBackorder: true })).toBe(MAX_QTY)
		expect(variantCap({ ...sandal, manageInventory: false })).toBe(MAX_QTY)
		expect(variantCap({ ...rose, active: false })).toBe(0)
	})
	it('adds up the mix', () => {
		expect(mixTotal({ '1': 1, '2': 2, '3': 0 })).toBe(3)
		expect(mixTotal({})).toBe(0)
	})
})

describe('typedStep', () => {
	it('takes a whole number inside the limits', () => {
		expect(typedStep('15', 1, MAX_QTY, 2)).toBe(15)
		expect(typedStep(' 7 ', 0, 12, 0)).toBe(7)
	})
	it('clamps to the minimum and to the stock', () => {
		expect(typedStep('2', 5, MAX_QTY, 5)).toBe(5)
		expect(typedStep('0', 1, MAX_QTY, 3)).toBe(1)
		expect(typedStep('50', 0, 12, 4)).toBe(12)
		expect(typedStep('0', 0, 12, 4)).toBe(0)
	})
	it('puts the last value back for anything not a whole number', () => {
		for (const raw of ['', '-2', '1.5', 'ten', '1 0']) expect(typedStep(raw, 1, MAX_QTY, 6)).toBe(6)
		expect(typedStep('3', 1, 0, 6)).toBe(6)
	})
})

describe("a variant's own minimum (D592)", () => {
	it('reads a variant mapped by the connector, or its metadata from an older one', () => {
		expect(variantMinOf({ minQuantity: 2 })).toBe(2)
		expect(variantMinOf({ metadata: { min_quantity: 3 } })).toBe(3)
		expect(variantMinOf({ minQuantity: 1, metadata: {} })).toBe(1)
		expect(variantMinOf(null)).toBe(1)
	})
	it('holds a bag line at its variant minimum whatever the other lines hold', () => {
		const six = { id: 'l1', productId: 'p', qty: 2, variantMinQuantity: 2 }
		const twenty = { id: 'l2', productId: 'p', qty: 5 }
		expect(lineFloor(six, [six, twenty])).toBe(2)
		expect(lineFloor(twenty, [six, twenty])).toBe(1)
		// Beside a product minimum of 10, the variant's own replaces it.
		expect(lineFloor({ ...six, minQuantity: 10 }, [{ ...six, minQuantity: 10 }, { ...twenty, minQuantity: 10 }])).toBe(2)
		// The six's own minimum governs it, so it counts toward no product minimum.
		expect(lineFloor({ ...twenty, minQuantity: 10 }, [{ ...six, minQuantity: 10 }, { ...twenty, minQuantity: 10 }])).toBe(10)
	})
	it('labels the line with the minimum that governs it', () => {
		expect(lineMinLabel({ variantMinQuantity: 2 })).toBe('Minimum order: 2')
		expect(lineMinLabel({ minQuantity: 10, minQuantityMixed: true, variantMinQuantity: 2 })).toBe('Minimum order: 2')
		expect(lineMinLabel({ minQuantity: 10, minQuantityMixed: true })).toBe('Minimum order: 10, in any mix')
		expect(lineMinLabel({ minQuantity: 1 })).toBe('')
	})
})

describe("a pack's own minimum", () => {
	const product = { minQuantity: 5 }
	const single = { metadata: {} }
	it('reads the connector field, or the engine field passed through, and keeps 1', () => {
		expect(packMinOf({ minQuantity: 1 })).toBe(1)
		expect(packMinOf({ min_quantity: 3 })).toBe(3)
		expect(packMinOf({})).toBeNull()
		expect(packMinOf({ min_quantity: null })).toBeNull()
		expect(packMinOf({ min_quantity: 0 })).toBeNull()
	})
	it('starts the stepper at the nearest minimum set: pack, then variant, then product', () => {
		// Singles in fives, a box of 12 alone.
		expect(selectionMin(product, single, null)).toBe(5)
		expect(selectionMin(product, single, { units: 12, minQuantity: 1 })).toBe(1)
		expect(selectionMin(product, { metadata: { min_quantity: 2 } }, null)).toBe(2)
		// A variant minimum of 1 replaces the product's 5.
		expect(selectionMin(product, { minQuantity: 1, metadata: { min_quantity: 1 } }, null)).toBe(1)
		// A pack with none of its own needs enough whole packs for the farther minimum, in units.
		expect(selectionMin(product, single, { units: 2 })).toBe(3)
		expect(selectionMin({ minQuantity: 1 }, single, { units: 12 })).toBe(1)
	})
	it("lets a variant's explicit 1 replace the product's minimum, and counts it toward no product minimum", () => {
		const single = { id: 'l1', productId: 'p', qty: 1, minQuantity: 5, variantMinQuantity: 1 }
		const plain = { id: 'l2', productId: 'p', qty: 2, minQuantity: 5, variantMinQuantity: null }
		expect(lineFloor(single, [single, plain])).toBe(1)
		expect(lineMinLabel(single)).toBe('')
		// The explicit-1 line is not the product minimum's to count: the plain line needs all five.
		expect(lineFloor(plain, [single, plain])).toBe(5)
		expect(lineMinLabel(plain)).toBe('Minimum order: 5')
	})
	it('holds a bag line at its pack minimum and labels it', () => {
		const box = { id: 'l1', productId: 'p', qty: 3, minQuantity: 10, variantMinQuantity: 5, packMinQuantity: 3 }
		expect(lineFloor(box, [box])).toBe(3)
		expect(lineMinLabel(box)).toBe('Minimum order: 3')
		expect(lineFloor({ ...box, packMinQuantity: undefined, pack_min_quantity: 1 }, [box])).toBe(1)
		expect(lineMinLabel({ ...box, packMinQuantity: 1 })).toBe('')
	})
})

describe('a Pack of 12 beside a Single minimum of 2', () => {
	// The Single variant is sold in twos; its Pack of 12 has a minimum of 1, or none of its own.
	const own = { id: 'l1', productId: 'p', variantId: 'v', qty: 1, variantMinQuantity: 2, packUnits: 12, packMinQuantity: 1 }
	const blank = { ...own, packMinQuantity: null }
	it('lets the cart take one pack, whether its own minimum says 1 or is blank', () => {
		expect(lineFloor(own, [own])).toBe(1)
		expect(lineFloor(blank, [blank])).toBe(1)
		expect(lineMinLabel(own)).toBe('')
		expect(lineMinLabel(blank)).toBe('')
	})
	it("keeps the Single's minimum on the Single line", () => {
		const single = { id: 'l2', productId: 'p', variantId: 'v', qty: 2, variantMinQuantity: 2, packUnits: null, packMinQuantity: null }
		expect(lineFloor(single, [single, own])).toBe(2)
		expect(lineMinLabel(single)).toBe('Minimum order: 2')
		// A blank pack's twelve units count toward the Single's two, as the engine counts them.
		expect(lineFloor(single, [single, blank])).toBe(1)
	})
	it('holds a blank pack to enough whole packs for a larger minimum in units', () => {
		const pair = { ...blank, packUnits: 2, variantMinQuantity: 5 }
		expect(lineFloor(pair, [pair])).toBe(3)
		expect(lineMinLabel(pair)).toBe('Minimum order: 3')
		expect(lineMinLabel({ ...blank, variantMinQuantity: null, minQuantity: 30 })).toBe('Minimum order: 3')
	})
})
