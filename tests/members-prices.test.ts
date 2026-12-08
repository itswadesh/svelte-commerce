import { describe, expect, it, vi } from 'vitest'

// GoCommerce D449: a members-only shop that shows its products sends a guest every price as null.
vi.mock('$lib/core/utils', () => ({ formatPrice: (n: number) => `₹${n.toFixed(2)}` }))
const { formatPrice, SIGN_IN_FOR_PRICES } = await import('$lib/utils/price')

describe('a price the engine kept from a guest', () => {
	it('reads as an invitation to sign in, never as a price of 0', () => {
		expect(formatPrice(null, 'INR')).toBe(SIGN_IN_FOR_PRICES)
		expect(SIGN_IN_FOR_PRICES).toBe('Sign in to see prices')
	})

	it('leaves every real price as it was, a free one included', () => {
		expect(formatPrice(0, 'INR')).toBe('₹0')
		expect(formatPrice(2799, 'INR')).toBe('₹2,799')
	})
})
