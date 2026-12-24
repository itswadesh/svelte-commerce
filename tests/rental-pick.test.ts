import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('$lib/core/connectors/init', () => ({ activeBackendProxy: () => ({ path: '/api-proxy' }) }))

import { addDays, holdRental, isRental, loadRental, needsDates, rangeProblem, rentalDays, rentalPick, type RentalOffer } from '../src/lib/product/rental-pick.svelte'

const offer: RentalOffer = {
	rental: true,
	today: '2027-01-04',
	last: '2027-03-05',
	min_days: 2,
	max_days: 10,
	deposit: { amount_minor: 500000, currency: 'INR' },
	variants: [{ variant_id: 9, units: 1, full: ['2027-01-10', '2027-01-11'] }]
}

afterEach(() => vi.unstubAllGlobals())

describe('renting a product by the day (GoCommerce ext/rentals)', () => {
	it('is a rental only when the product carries rental terms', () => {
		expect(isRental({ metadata: { rental: { min_days: 2 } } })).toBe(true)
		expect(isRental({ metadata: { rental: true } })).toBe(false)
		expect(isRental(null)).toBe(false)
	})

	it('charges the nights between pickup and return, and one day for the same day', () => {
		expect(rentalDays('2027-01-04', '2027-01-04')).toBe(1)
		expect(rentalDays('2027-01-04', '2027-01-07')).toBe(3)
		expect(rentalDays('2027-03-27', '2027-03-29')).toBe(2)
		expect(rentalDays('2027-01-07', '2027-01-04')).toBe(0)
		expect(addDays('2027-01-31', 1)).toBe('2027-02-01')
	})

	it('refuses a range the shop cannot take, counting both ends', () => {
		expect(rangeProblem(offer, 9, '2027-01-05', '2027-01-07')).toBe('')
		expect(rangeProblem(offer, 9, '2027-01-05', '2027-01-06')).toMatch(/at least 2 days/)
		expect(rangeProblem(offer, 9, '2027-01-05', '2027-01-20')).toMatch(/At most 10/)
		expect(rangeProblem(offer, 9, '2027-01-03', '2027-01-06')).toMatch(/another pickup/)
		expect(rangeProblem(offer, 9, '2027-01-08', '2027-01-10')).toMatch(/Already booked/)
		expect(rangeProblem(offer, 9, '2027-01-12', '2027-01-14')).toBe('')
		expect(rangeProblem(offer, 10, '2027-01-08', '2027-01-10')).toBe('')
	})

	it('asks for dates only once the engine answered, and holds them on the bag', async () => {
		const sent: { url: string; body?: string }[] = []
		vi.stubGlobal('fetch', async (url: string, init?: { body?: string }) => {
			sent.push({ url, body: init?.body })
			const data = url.includes('/products/4') ? offer : url.includes('/products/') ? { rental: false } : { days: 3 }
			return new Response(JSON.stringify({ data }), { status: 200 })
		})
		expect(await loadRental('5')).toBeNull()
		Object.assign(rentalPick, { productId: '4', start: '2027-01-05', end: '2027-01-08', offer: null })
		expect(needsDates('4')).toBe(false)
		rentalPick.offer = await loadRental('4')
		expect(needsDates('4')).toBe(true)
		expect(await holdRental('4', 9, 'cart-1')).toBe(true)
		expect(sent.at(-1)?.url).toBe('/api-proxy/x/rentals/carts/cart-1/rentals')
		expect(JSON.parse(sent.at(-1)?.body ?? '{}')).toEqual({ variant_id: 9, start: '2027-01-05', end: '2027-01-08' })
	})
})
