import { describe, it, expect } from 'vitest'
import { BUY_NOW_CHECKOUT, buyNowOn, templateBuyNow } from '$lib/product/buy-now'
import { isCheckoutStep } from '$lib/sign-in-first'

// The shop's Buy now switch (GoCommerce ext/layouts, the product page's Product section, buy_now).
describe('Buy now', () => {
	it('is on only when the Product section says true', () => {
		expect(buyNowOn({ buy_now: true })).toBe(true)
		expect(buyNowOn({ buy_now: false })).toBe(false)
		expect(buyNowOn({ buy_now: 'true' })).toBe(false)
		expect(buyNowOn({})).toBe(false)
		expect(buyNowOn(null)).toBe(false)
		expect(buyNowOn(undefined)).toBe(false)
	})

	it('is read from the template the page was drawn in, and is off without one', () => {
		const layout = (settings: Record<string, unknown>) => ({
			page: 'product',
			sections: [
				{ id: 'r', type: 'product-reviews', settings: { buy_now: true } },
				{ id: 'm', type: 'main-product', settings }
			]
		})
		expect(templateBuyNow(layout({ buy_now: true }))).toBe(true)
		// A page published before the switch existed has a Product section with no settings.
		expect(templateBuyNow(layout({}))).toBe(false)
		// Another section's setting of the same name is not the switch.
		expect(templateBuyNow({ page: 'product', sections: [{ id: 'r', type: 'product-reviews', settings: { buy_now: true } }] })).toBe(false)
		expect(templateBuyNow(null)).toBe(false)
		expect(templateBuyNow({ page: 'product' } as never)).toBe(false)
	})

	it('goes to the checkout step that asks a guest to sign in when the store wants it', () => {
		expect(BUY_NOW_CHECKOUT).toBe('/checkout/address')
		expect(isCheckoutStep(BUY_NOW_CHECKOUT)).toBe(true)
	})
})
