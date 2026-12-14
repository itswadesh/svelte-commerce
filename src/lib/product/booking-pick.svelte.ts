import { toast } from 'svelte-sonner'
import { cartService } from '$lib/core/services'

// Booking a product for a time slot (GoCommerce D463). The picker on the product page and the add
// button sit in different components (the button twice, in the buy box and the phone's sticky
// bar), so the pick is shared here, keyed by product so another product's page starts empty.

export type BookingSlot = { date: string; time: string; left: number }

export const bookingPick = $state<{ productId: string; date: string; time: string }>({ productId: '', date: '', time: '' })

/** Whether the product is booked by time: its metadata says so, and the engine is asked for slots. */
export const isBookable = (product: { metadata?: Record<string, unknown> | null } | null | undefined) => product?.metadata?.bookable === true

/** The chosen slot for this product, or null. */
export function pickFor(productId: string): { date: string; time: string } | null {
	return bookingPick.productId === productId && bookingPick.date && bookingPick.time ? { date: bookingPick.date, time: bookingPick.time } : null
}

// A restaurant's table bookings (GoCommerce D572): `tables` is on, the quantity is the party, each
// slot's `left` is the most one free table seats, and `max_party` the largest table.
type Offer = { bookable: boolean; minutes: number; slots: BookingSlot[]; tables?: boolean; max_party?: number }
type Svc = {
	bookingSlots?: (productId: string | number) => Promise<Offer>
	setLineBooking?: (q: { cartId?: string | null; variantId: string | number; date: string; time: string }) => Promise<{ when: string }>
}
const svc = () => cartService as unknown as Svc

/** The product's open slots, or null when the store does not take bookings for it (or the connector cannot ask). */
export async function loadSlots(productId: string): Promise<{ minutes: number; slots: BookingSlot[]; maxParty: number } | null> {
	const ask = svc().bookingSlots
	if (typeof ask !== 'function') return null
	try {
		const offer = await ask.call(cartService, productId)
		return offer?.bookable ? { minutes: offer.minutes, slots: offer.slots ?? [], maxParty: offer.tables ? (offer.max_party ?? 0) : 0 } : null
	} catch {
		return null
	}
}

/** Holds the picked slot for the variant just added to the bag. Checkout books it, or refuses a full one. */
export async function holdBooking(productId: string, variantId: string | number, cartId?: string | null): Promise<boolean> {
	const pick = pickFor(productId)
	const hold = svc().setLineBooking
	if (!pick || typeof hold !== 'function') return false
	try {
		await hold.call(cartService, { cartId, variantId, ...pick })
		return true
	} catch (err) {
		toast.error('Could not keep that time', { description: (err as Error)?.message })
		return false
	}
}

/** Days with at least one open slot, in order, each with its slots. */
export function byDay(slots: BookingSlot[]): { date: string; slots: BookingSlot[] }[] {
	const out: { date: string; slots: BookingSlot[] }[] = []
	for (const s of slots) {
		const last = out[out.length - 1]
		if (last?.date === s.date) last.slots.push(s)
		else out.push({ date: s.date, slots: [s] })
	}
	return out
}
