import { describe, it, expect, vi } from 'vitest'

// A cash-on-delivery sale the engine tells Meta about once delivered (GoCommerce D493): the Meta
// pixel must not count it at checkout too, while GA4 and the other pixels still do.

const fireGTagEvent = vi.fn()
vi.mock('$lib/core/utils/index.js', () => ({ fireGTagEvent }))
vi.mock('$lib/klaviyo', () => ({ klaviyoTrackPlacedOrder: vi.fn(), klaviyoIdentify: vi.fn() }))

const { trackOrderPlaced } = await import('$lib/purchase-tracking')
const { vendorCalls } = await import('$lib/ad-tags')

const order = (orderNo: string, over: Record<string, any> = {}) => ({
	orderNo,
	total: 998,
	amount: { total: 998, shipping: 0 },
	lineItems: [{ productId: 'p1', title: 'Tee', sku: 'TEE-M', price: 499, qty: 2 }],
	...over
})
// What core's fireGTagEvent hands window.gtag for that purchase, which the ad tags hear.
const heard = (orderNo: string) =>
	vendorCalls('purchase', { transaction_id: orderNo, currency: 'INR', value: 998, items: [{ item_id: 'TEE-M', price: 499, quantity: 2 }] }, [
		'meta',
		'tiktok',
		'ga4'
	]).map((c) => c.slice(0, 3).join(' '))

describe('Meta Purchase deferred to delivery', () => {
	it('skips only the Meta pixel’s Purchase when the engine sends it on delivery', () => {
		trackOrderPlaced([order('GC-COD-1', { metaPurchaseDeferred: true })], 'INR')
		expect(fireGTagEvent).toHaveBeenCalledWith('purchase', expect.objectContaining({ orderNo: 'GC-COD-1' }))
		expect(heard('GC-COD-1')).toEqual(['tiktok track Purchase', 'ga4 event purchase'])
	})

	it('fires the Meta pixel’s Purchase as before when not deferred', () => {
		trackOrderPlaced([order('GC-PAID-2', { metaPurchaseDeferred: false })], 'INR')
		expect(heard('GC-PAID-2')).toEqual(['meta track Purchase', 'tiktok track Purchase', 'ga4 event purchase'])
	})
})
