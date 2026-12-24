import { describe, expect, it } from 'vitest'
import { activeShippingZones, offerOf, returnPolicyOf, shippingDetailsOf } from '$lib/components/seo/merchant-listing'

const zone = (rate: object) => ({ active: true, countries: [{ countryCode: 'IN' }], shippingRates: [{ active: true, ...rate }] })
const base = { priceValidUntil: '2027-01-01', condition: 'https://schema.org/NewCondition', currency: 'INR' }
const item = { url: 'https://s.test/products/a', price: 100, availability: 'https://schema.org/InStock' }

describe('shippingDetailsOf', () => {
	it('states destination, flat rate and transit time from the store zone', () => {
		const zones = activeShippingZones([zone({ baseRate: 50, handlingFee: 10, estimatedMinDays: 3, estimatedMaxDays: 5 })])
		const [d] = shippingDetailsOf(zones, 'INR')
		expect(d.shippingDestination).toEqual([{ '@type': 'DefinedRegion', addressCountry: 'IN' }])
		expect(d.shippingRate).toEqual({ '@type': 'MonetaryAmount', value: 60, currency: 'INR' })
		expect(d.deliveryTime?.transitTime).toMatchObject({ minValue: 3, maxValue: 5, unitCode: 'DAY' })
	})
	it('leaves out the rate when it depends on the cart, and the time when none is set', () => {
		const [d] = shippingDetailsOf(activeShippingZones([zone({ baseRate: 50, freeShippingThreshold: 999 })]), 'INR')
		expect(d.shippingRate).toBeUndefined()
		expect(d.deliveryTime).toBeUndefined()
	})
	it('emits nothing for a store with no usable zone', () => {
		expect(activeShippingZones([])).toEqual([])
		expect(activeShippingZones([{ active: false, countries: [{ countryCode: 'IN' }], shippingRates: [{ active: true }] }])).toEqual([])
		expect(activeShippingZones([{ active: true, countries: [], shippingRates: [{ active: true }] }])).toEqual([])
	})
})

describe('returnPolicyOf', () => {
	const input = { stated: true, origin: 'https://s.test', countries: ['IN'] }
	it('omits returnMethod and returnFees unless the store sets them', () => {
		const p = returnPolicyOf({ ...input, method: null, fees: null })!
		expect(p.merchantReturnDays).toBeGreaterThan(0)
		expect(p).not.toHaveProperty('returnMethod')
		expect(p).not.toHaveProperty('returnFees')
	})
	it('states them when set, FreeReturn only for free', () => {
		expect(returnPolicyOf({ ...input, method: 'mail', fees: 'free' })).toMatchObject({
			returnMethod: 'https://schema.org/ReturnByMail',
			returnFees: 'https://schema.org/FreeReturn'
		})
		expect(returnPolicyOf({ ...input, method: 'store', fees: 'customer' })).toMatchObject({
			returnMethod: 'https://schema.org/ReturnInStore',
			returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility'
		})
	})
	it('says nothing when the store has published no return policy', () => {
		expect(returnPolicyOf({ ...input, stated: false })).toBeUndefined()
	})
	it('falls back to the store country when no zone names one', () => {
		expect(returnPolicyOf({ ...input, countries: [], fallbackCountry: 'IN', method: null, fees: null })?.applicableCountry).toBe('IN')
	})
})

describe('offerOf', () => {
	it('carries shipping and returns for a store with full settings', () => {
		const shippingDetails = shippingDetailsOf(activeShippingZones([zone({ baseRate: 50 })]), 'INR')
		const returnPolicy = returnPolicyOf({ stated: true, origin: 'https://s.test', countries: ['IN'], method: 'mail', fees: 'free' })
		const o = offerOf({ ...base, item, product: {}, shippingDetails, returnPolicy })
		expect(o.shippingDetails).toHaveLength(1)
		expect(o.hasMerchantReturnPolicy).toMatchObject({ returnMethod: 'https://schema.org/ReturnByMail', returnFees: 'https://schema.org/FreeReturn' })
		expect(o).not.toHaveProperty('validFrom')
	})
	it('omits both for a store with none', () => {
		const o = offerOf({ ...base, item, product: {}, shippingDetails: [], returnPolicy: undefined })
		expect(o).not.toHaveProperty('shippingDetails')
		expect(o).not.toHaveProperty('hasMerchantReturnPolicy')
	})
	it("lets the product's own policy win over the store's", () => {
		const returnPolicy = returnPolicyOf({ stated: true, origin: 'https://s.test', countries: ['IN'], method: null, fees: null })
		const o = offerOf({ ...base, item, product: { hasMerchantReturnPolicy: { merchantReturnDays: 30 } }, shippingDetails: [], returnPolicy })
		expect(o.hasMerchantReturnPolicy).toMatchObject({ merchantReturnDays: 30, applicableCountry: ['IN'] })
	})
})
