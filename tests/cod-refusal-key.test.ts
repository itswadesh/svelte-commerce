import { describe, expect, it, vi } from 'vitest'

vi.mock('$lib/services', () => ({ checkoutService: {} }))
vi.mock('$lib/core/services', () => ({ checkoutService: {} }))
import { codRefusalKey } from '$lib/checkout/place-order'

describe('codRefusalKey', () => {
	const delivery = { pickup: false, total: 1050, shippingAddress: { zip: '500001' } }

	it('brings cash on delivery back for home delivery after a pickup refused it (D402)', () => {
		// A shopper chose pickup with cash on delivery selected; checkout refused it for pickup.
		// Switching to home delivery, same PIN, same total, must not inherit that refusal.
		expect(codRefusalKey({ ...delivery, pickup: true })).not.toBe(codRefusalKey(delivery))
	})

	it('still keeps a refusal for the same delivery, PIN and total', () => {
		expect(codRefusalKey({ ...delivery })).toBe(codRefusalKey(delivery))
		expect(codRefusalKey({ ...delivery, shippingAddress: { zip: '751001' } })).not.toBe(codRefusalKey(delivery))
	})

	it('reads an empty cart', () => {
		expect(codRefusalKey(null)).toBe('||delivery')
	})
})
