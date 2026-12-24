import { describe, expect, it, vi } from 'vitest'

const calls: unknown[] = []
vi.mock('$lib/core/services', () => ({
	cartService: {
		bookingSlots: async (id: string) =>
			id === '5'
				? { bookable: true, minutes: 30, slots: [{ date: '2026-12-12', time: '10:00', left: 1 }] }
				: id === '8'
					? { bookable: true, minutes: 90, slots: [], tables: true, max_party: 6 }
					: id === '9'
						? { bookable: true, minutes: 120, slots: [{ date: '2026-12-26', time: '10:00', left: 3 }], cake: { message_max: 20 } }
						: { bookable: false, minutes: 0, slots: [] },
		setLineBooking: async (q: unknown) => (calls.push(q), { when: 'Sat 12 Dec 2026, 10:00–10:30' })
	}
}))
vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('$lib/core/connectors/init', () => ({ activeBackendProxy: () => ({ path: '/api-proxy' }) }))

import { bookingPick, byDay, holdBooking, isBookable, loadSlots, pickFor, windowOf } from '../src/lib/product/booking-pick.svelte'

describe('booking a product for a time slot (GoCommerce D463)', () => {
	it('is asked for only when the product says it is booked by time', () => {
		expect(isBookable({ metadata: { bookable: true } })).toBe(true)
		expect(isBookable({ metadata: { bookable: 'yes' } })).toBe(false)
		expect(isBookable(null)).toBe(false)
	})

	it('groups the open slots by day, in order', () => {
		const days = byDay([
			{ date: '2026-12-12', time: '10:00', left: 1 },
			{ date: '2026-12-12', time: '10:30', left: 2 },
			{ date: '2026-12-13', time: '09:00', left: 1 }
		])
		expect(days.map((d) => [d.date, d.slots.length])).toEqual([
			['2026-12-12', 2],
			['2026-12-13', 1]
		])
	})

	it('reads the slots, and holds only a complete pick for the same product', async () => {
		expect(await loadSlots('6')).toBeNull()
		expect((await loadSlots('5'))?.slots).toHaveLength(1)
		// A restaurant (D572) says how large a party its largest table seats; other stores, none.
		expect((await loadSlots('5'))?.maxParty).toBe(0)
		expect((await loadSlots('8'))?.maxParty).toBe(6)

		Object.assign(bookingPick, { productId: '5', date: '2026-12-12', time: '' })
		expect(pickFor('5')).toBeNull()
		expect(await holdBooking('5', 7, 'cart_b')).toBe(false)

		bookingPick.time = '10:00'
		expect(pickFor('6')).toBeNull()
		expect(await holdBooking('5', 7, 'cart_b')).toBe(true)
		expect(calls).toEqual([{ cartId: 'cart_b', variantId: 7, date: '2026-12-12', time: '10:00' }])
	})

	it('at a salon (D582) reads the times one person is free and holds the booking with them', async () => {
		const asked: { url: string; init?: RequestInit }[] = []
		vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
			asked.push({ url, init })
			const data = init?.method === 'PUT' ? { when: 'with Priya' } : { bookable: true, minutes: 45, slots: [{ date: '2026-12-12', time: '11:00', left: 1 }], staff: [{ id: 3, name: 'Priya' }] }
			return new Response(JSON.stringify({ data }), { status: 200 })
		})
		const offer = await loadSlots('5', 3)
		expect(offer?.staff).toEqual([{ id: 3, name: 'Priya' }])
		expect(asked[0].url).toBe('/api-proxy/x/bookings/products/5/slots?staff=3')

		Object.assign(bookingPick, { productId: '5', date: '2026-12-12', time: '11:00', staffId: 3 })
		calls.length = 0
		expect(await holdBooking('5', 7, 'cart_b')).toBe(true)
		expect(calls).toEqual([])
		expect(asked[1].url).toBe('/api-proxy/x/bookings/carts/cart_b/bookings')
		expect(JSON.parse(String(asked[1].init?.body))).toEqual({ variant_id: 7, date: '2026-12-12', time: '11:00', staff_id: 3 })
		vi.unstubAllGlobals()
	})

	it('at a bakery (D625) shows delivery windows and holds the cake with its message', async () => {
		expect(windowOf('10:00', 120)).toBe('10:00–12:00')
		expect(windowOf('22:30', 120)).toBe('22:30–00:30')
		expect(windowOf('10:00', 0)).toBe('10:00')
		expect((await loadSlots('9'))?.cakeMax).toBe(20)
		expect((await loadSlots('5'))?.cakeMax).toBe(-1)

		const asked: { url: string; init?: RequestInit }[] = []
		vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
			asked.push({ url, init })
			return new Response(JSON.stringify({ data: { when: 'Sat 26 Dec 2026, 10:00–12:00' } }), { status: 200 })
		})
		Object.assign(bookingPick, { productId: '9', date: '2026-12-26', time: '10:00', staffId: 0, cakeMax: 20, message: '  Happy birthday Riya ' })
		calls.length = 0
		expect(await holdBooking('9', 11, 'cart_c')).toBe(true)
		expect(calls).toEqual([])
		expect(asked[0].url).toBe('/api-proxy/x/bookings/carts/cart_c/bookings')
		expect(JSON.parse(String(asked[0].init?.body))).toEqual({ variant_id: 11, date: '2026-12-26', time: '10:00', staff_id: 0, message: 'Happy birthday Riya' })

		// No message typed: the connector's own hold, as for any booking.
		bookingPick.message = ''
		expect(await holdBooking('9', 11, 'cart_c')).toBe(true)
		expect(calls).toEqual([{ cartId: 'cart_c', variantId: 11, date: '2026-12-26', time: '10:00' }])
		vi.unstubAllGlobals()
	})
})
