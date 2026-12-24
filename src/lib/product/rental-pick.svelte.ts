import { toast } from 'svelte-sonner'
import { activeBackendProxy } from '$lib/core/connectors/init'

// Renting a product by the day (GoCommerce ext/rentals). The picker on the product page and the add
// button sit in different components, so the pick is shared here, keyed by product so another
// product's page starts empty. The bag line's quantity is the number of days: the variant's price is
// one day's.

export type Money = { amount_minor: number; currency: string }
export type RentalOffer = {
	rental: boolean
	today: string
	last: string
	min_days: number
	max_days: number
	deposit: Money
	deposit_terms?: string
	variants: { variant_id: number; units: number; full: string[] }[]
}

// `offer` is set only once the engine has answered for this product with Rentals on, so a store that
// switched Rentals off sells the product as it stands and asks for no dates.
export const rentalPick = $state<{ productId: string; start: string; end: string; offer: RentalOffer | null }>({
	productId: '',
	start: '',
	end: '',
	offer: null
})

/** Whether the product's metadata makes it a rental; the engine still decides whether Rentals is on. */
export const isRental = (product: { metadata?: Record<string, unknown> | null } | null | undefined) => {
	const r = product?.metadata?.rental
	return !!r && typeof r === 'object' && !Array.isArray(r)
}

/** Whether this product's page must have dates picked before it goes into the bag. */
export const needsDates = (productId: string) => rentalPick.productId === productId && !!rentalPick.offer

const parse = (iso: string) => {
	const [y, m, d] = iso.split('-').map(Number)
	return Date.UTC(y, m - 1, d)
}
export const addDays = (iso: string, n: number) => new Date(parse(iso) + n * 86_400_000).toISOString().slice(0, 10)

/** Days charged for a pickup on start and a return on end: the nights between, one for the same day. */
export function rentalDays(start: string, end: string): number {
	if (!start || !end) return 0
	const n = Math.round((parse(end) - parse(start)) / 86_400_000)
	return n < 0 ? 0 : Math.max(1, n)
}

/** Why start to end cannot be booked for the variant, or '' when it can. Both ends count as days out. */
export function rangeProblem(offer: RentalOffer, variantId: number | string, start: string, end: string): string {
	if (!start || !end) return 'Choose a pickup and a return date'
	if (end < start) return 'The return date is before the pickup date'
	const days = rentalDays(start, end)
	if (days < offer.min_days) return `Rented for at least ${offer.min_days} days`
	if (days > offer.max_days) return `At most ${offer.max_days} days per rental`
	if (start < offer.today || start > offer.last) return 'Choose another pickup date'
	const full = new Set(offer.variants.find((v) => String(v.variant_id) === String(variantId))?.full ?? [])
	for (let d = start; d <= end; d = addDays(d, 1)) if (full.has(d)) return 'Already booked for some of those days'
	return ''
}

async function direct<T>(path: string, init?: { method: string; body: unknown }): Promise<T> {
	const base = activeBackendProxy()?.path
	if (!base) throw new Error('Rentals cannot be booked online right now.')
	const res = await fetch(base + path, {
		method: init?.method ?? 'GET',
		headers: { accept: 'application/json', ...(init ? { 'content-type': 'application/json' } : {}) },
		body: init ? JSON.stringify(init.body) : undefined
	})
	const j = await res.json().catch(() => null)
	if (!res.ok) throw new Error(j?.error?.message ?? j?.message ?? 'Please try again.')
	return j?.data as T
}

/** The product's rental terms and booked days, or null when the store does not rent it out. */
export async function loadRental(productId: string): Promise<RentalOffer | null> {
	try {
		const offer = await direct<RentalOffer>(`/x/rentals/products/${encodeURIComponent(productId)}`)
		return offer?.rental ? offer : null
	} catch {
		return null
	}
}

/** Holds the picked dates for the variant just added to the bag. Checkout books them, or refuses taken ones. */
export async function holdRental(productId: string, variantId: string | number, cartId?: string | null): Promise<boolean> {
	if (!needsDates(productId) || !rentalPick.start || !rentalPick.end) return false
	const cart = cartId || readCartId()
	if (!cart) return false
	try {
		await direct(`/x/rentals/carts/${encodeURIComponent(cart)}/rentals`, {
			method: 'PUT',
			body: { variant_id: Number(variantId), start: rentalPick.start, end: rentalPick.end }
		})
		return true
	} catch (err) {
		toast.error('Could not keep those dates', { description: (err as Error)?.message })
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
