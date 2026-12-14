import { describe, expect, it } from 'vitest'
import { bagBadgeCount } from '../src/lib/components/nav/bag-badge'

describe('bagBadgeCount', () => {
	it('shows the quantity even when the bag has no usable total', () => {
		for (const total of [null, undefined, NaN, 0]) {
			expect(bagBadgeCount({ qty: 3, lineItems: [{}, {}], total } as never)).toBe(3)
		}
	})
	it('shows nothing for an empty or missing bag', () => {
		expect(bagBadgeCount(null)).toBe(0)
		expect(bagBadgeCount({ qty: 0, lineItems: [] })).toBe(0)
	})
})
