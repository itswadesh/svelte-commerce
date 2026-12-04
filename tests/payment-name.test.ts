import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

// The store's own name for a payment method (GoCommerce D415).
describe('the order confirmation names the payment method as the store does', () => {
	it('shows the store’s name when the order has one, and the method’s code otherwise', () => {
		const page = readFileSync('src/routes/(www)/checkout/success/+page.svelte', 'utf8')
		const named = page.indexOf('{#if firstOrder.paymentMethodName}')
		expect(named).toBeGreaterThan(0)
		expect(page.indexOf('{firstOrder.paymentMethodName}')).toBeGreaterThan(named)
		// The code is still the fallback, and still what the outcome logic reads.
		expect(page.indexOf("String(firstOrder.paymentMethod).replace(")).toBeGreaterThan(named)
	})
})
