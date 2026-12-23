import { toast } from 'svelte-sonner'
import { cartService } from '$lib/core/services'
import { activeBackendProxy } from '$lib/core/connectors/init'

// Booking a product for a time slot (GoCommerce D463). The picker on the product page and the add
// button sit in different components (the button twice, in the buy box and the phone's sticky
// bar), so the pick is shared here, keyed by product so another product's page starts empty.

export type BookingSlot = { date: string; time: string; left: number }

// staffId is the person chosen at a salon (GoCommerce D582); 0 is anyone free.
// At a bakery (GoCommerce D625) the slot is the cake's delivery: cakeMax is the most letters the
// store writes on it (0 asks for none, -1 is not a cake) and message what the shopper typed.
export const bookingPick = $state<{ productId: string; date: string; time: string; staffId: number; cakeMax: number; message: string }>({
	productId: '',
	date: '',
	time: '',
	staffId: 0,
	cakeMax: -1,
	message: ''
})

/** Whether the product is booked by time: its metadata says so, and the engine is asked for slots. */
export const isBookable = (product: { metadata?: Record<string, unknown> | null } | null | undefined) => product?.metadata?.bookable === true

/** The chosen slot for this product, or null. */
export function pickFor(productId: string): { date: string; time: string } | null {
	return bookingPick.productId === productId && bookingPick.date && bookingPick.time ? { date: bookingPick.date, time: bookingPick.time } : null
}

// A restaurant's table bookings (GoCommerce D572): `tables` is on, the quantity is the party, each
// slot's `left` is the most one free table seats, and `max_party` the largest table.
// A salon's people (D582): `staff` lists who does the service; each slot's `left` is how many are free.
export type StaffOption = { id: number; name: string }
type Offer = {
	bookable: boolean
	minutes: number
	slots: BookingSlot[]
	tables?: boolean
	max_party?: number
	staff?: StaffOption[]
	cake?: { message_max: number }
}
type Svc = {
	bookingSlots?: (productId: string | number) => Promise<Offer>
	setLineBooking?: (q: { cartId?: string | null; variantId: string | number; date: string; time: string }) => Promise<{ when: string }>
}
const svc = () => cartService as unknown as Svc

// The connector has no staff parameter, so one person's times and a hold with a person go to the
// engine directly, as the delivery plan form does.
async function direct<T>(path: string, init?: { method: string; body: unknown }): Promise<T> {
	const base = activeBackendProxy()?.path
	if (!base) throw new Error('Bookings cannot be made online right now.')
	const res = await fetch(base + path, {
		method: init?.method ?? 'GET',
		headers: { accept: 'application/json', ...(init ? { 'content-type': 'application/json' } : {}) },
		body: init ? JSON.stringify(init.body) : undefined
	})
	const j = await res.json().catch(() => null)
	if (!res.ok) throw new Error(j?.error?.message ?? j?.message ?? 'Please try again.')
	return j?.data as T
}

/** The product's open slots, or null when the store does not take bookings for it (or the connector cannot ask).
 * With staffId, only that person's free times. */
export async function loadSlots(
	productId: string,
	staffId = 0
): Promise<{ minutes: number; slots: BookingSlot[]; maxParty: number; staff: StaffOption[]; cakeMax: number } | null> {
	const ask = svc().bookingSlots
	if (typeof ask !== 'function') return null
	try {
		const offer = staffId
			? await direct<Offer>(`/x/bookings/products/${encodeURIComponent(productId)}/slots?staff=${staffId}`)
			: await ask.call(cartService, productId)
		return offer?.bookable
			? {
					minutes: offer.minutes,
					slots: offer.slots ?? [],
					maxParty: offer.tables ? (offer.max_party ?? 0) : 0,
					staff: activeBackendProxy() ? (offer.staff ?? []) : [],
					// The message goes with the hold, which only the engine directly takes.
					cakeMax: offer.cake && activeBackendProxy() ? Math.max(0, offer.cake.message_max) : -1
				}
			: null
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
		const cart = cartId || readCartId()
		const message = bookingPick.cakeMax > 0 ? bookingPick.message.trim() : ''
		if ((bookingPick.staffId || message) && cart)
			await direct(`/x/bookings/carts/${encodeURIComponent(cart)}/bookings`, {
				method: 'PUT',
				body: { variant_id: Number(variantId), ...pick, staff_id: bookingPick.staffId, ...(message ? { message } : {}) }
			})
		else await hold.call(cartService, { cartId, variantId, ...pick })
		return true
	} catch (err) {
		toast.error('Could not keep that time', { description: (err as Error)?.message })
		return false
	}
}

// Where the connector keeps the bag's id.
function readCartId(): string | null {
	try {
		const v = localStorage.getItem('cart_id')
		return v && v !== 'undefined' && v !== 'null' ? v : null
	} catch {
		return null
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

/** A slot as a delivery window, "10:00–12:00", when its length is known; its start otherwise. */
export function windowOf(time: string, minutes: number): string {
	const [h, m] = time.split(':').map(Number)
	if (!minutes || Number.isNaN(h) || Number.isNaN(m)) return time
	const end = h * 60 + m + minutes
	const pad = (n: number) => String(n).padStart(2, '0')
	return `${time}–${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`
}
