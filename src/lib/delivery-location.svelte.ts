/**
 * The shopper's chosen delivery spot (GoCommerce D413): set on the home page's location bar or the
 * checkout map, kept in this browser, and the start of an empty address form at checkout.
 */

export type DeliverySpot = {
	/** No pin when the shopper typed the address instead of using the map. */
	lat?: number
	lng?: number
	address_1?: string
	address_2?: string
	city?: string
	state?: string
	zip?: string
	countryCode?: string
}

const KEY = 'delivery-location'
const FIELDS = ['address_1', 'address_2', 'city', 'state', 'zip', 'countryCode'] as const

/** A six-digit Indian PIN code from what was typed, or null. */
export function cleanPin(raw: unknown): string | null {
	const pin = String(raw ?? '').trim()
	return /^[1-9][0-9]{5}$/.test(pin) ? pin : null
}

/**
 * What a stored or saved value holds, if it is a real spot: a pin and the address lines as text, or
 * a typed address with a PIN code and no pin. A pin that is there but broken is no spot at all.
 */
export function asSpot(v: any): DeliverySpot | null {
	if (!v) return null
	const pinned = Number.isFinite(v.lat) && Number.isFinite(v.lng) && Math.abs(v.lat) <= 90 && Math.abs(v.lng) <= 180
	if (!pinned && (v.lat != null || v.lng != null)) return null
	const spot: DeliverySpot = pinned ? { lat: v.lat, lng: v.lng } : {}
	for (const f of FIELDS) if (typeof v[f] === 'string' && v[f].trim()) spot[f] = v[f].trim()
	return pinned || spot.zip ? spot : null
}

export const deliverySpot = $state<{ value: DeliverySpot | null; loaded: boolean }>({ value: null, loaded: false })

export function loadSpot(): DeliverySpot | null {
	if (!deliverySpot.loaded) {
		try {
			deliverySpot.value = asSpot(JSON.parse(localStorage.getItem(KEY) || 'null'))
		} catch {
			deliverySpot.value = null
		}
		deliverySpot.loaded = true
	}
	return deliverySpot.value
}

export function saveSpot(v: unknown) {
	const spot = asSpot(v)
	if (!spot) return
	deliverySpot.value = spot
	deliverySpot.loaded = true
	try {
		localStorage.setItem(KEY, JSON.stringify(spot))
	} catch {
		// Private browsing or a full store: the bar still shows it for this visit.
	}
}

/** The bar's two lines: the area in bold, then building, city and PIN. */
export function spotLines(spot: DeliverySpot): { title: string; detail: string } {
	const title = spot.address_2 || spot.address_1 || spot.city || (spot.lat == null ? `PIN ${spot.zip}` : 'Pinned on the map')
	const detail = [spot.address_2 ? spot.address_1 : '', spot.city, spot.zip].filter(Boolean).join(', ')
	return { title, detail }
}

/**
 * Starts an empty address form from the chosen spot. Only a form with no address line and no pin
 * of its own: an address the shopper is editing, or one checkout already holds, is theirs.
 */
export function fillFromSpot(address: Record<string, any>, spot: DeliverySpot | null): boolean {
	if (!spot || !address || String(address.address_1 ?? '').trim() || Number.isFinite(address.lat)) return false
	for (const f of FIELDS) if (spot[f] && !String(address[f] ?? '').trim()) address[f] = spot[f]
	if (spot.lat != null) {
		address.lat = spot.lat
		address.lng = spot.lng
	}
	return true
}

/** A signed-in shopper's spot when this browser has none: their default saved address with a pin, else the first with one. */
export function spotFromBook(addresses: any[] | null | undefined): DeliverySpot | null {
	const pinned = (addresses ?? []).filter((a) => asSpot(a)?.lat != null)
	return asSpot(pinned.find((a) => a.isPrimary || a.is_default) ?? pinned[0])
}
