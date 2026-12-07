import { describe, expect, it } from 'vitest'
import { MAX_QTY, parseQty } from '../src/lib/utils/qty'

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
