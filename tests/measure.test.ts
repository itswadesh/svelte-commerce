import { describe, expect, it } from 'vitest'
import { measureLabel } from '../src/lib/product/measure'

// All In One Store, 19 Dec 2026: a tube sold as "4 ml" read in grams. The figure and unit now come from
// the variant (D592, connector 0.113.0); the row's label has to agree with them.
describe('measureLabel', () => {
	it('calls a volume a volume', () => {
		for (const unit of ['ml', 'L', 'l', 'cl', ' Ltr ']) expect(measureLabel(unit)).toBe('Volume')
	})

	it('keeps Weight for weights and for no unit', () => {
		for (const unit of ['g', 'kg', 'oz', 'lb', '', null, undefined]) expect(measureLabel(unit)).toBe('Weight')
	})
})
