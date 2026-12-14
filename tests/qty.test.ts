import { describe, expect, it } from 'vitest'
import { MAX_QTY, lineFloor, minQtyOf, mixTotal, mixVariants, parseQty, typedStep, variantCap } from '../src/lib/utils/qty'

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
