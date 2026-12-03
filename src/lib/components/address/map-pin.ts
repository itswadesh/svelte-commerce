/**
 * The map pin picker (GoCommerce D412): where the map opens, and when a move is worth asking the
 * engine what address it is. The map is OpenFreeMap's, which needs no key and sets no limits.
 */

export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

export type Point = { lat: number; lng: number }

/** India's middle, for a store that set no location and a phone that gave none. */
const INDIA: Point & { zoom: number } = { lat: 20.5937, lng: 78.9629, zoom: 4 }

/** Where the map opens before the phone answers: the store's own pin when it set one, else India. */
export function startPoint(mapLocation: unknown): Point & { zoom: number } {
	const m = String(mapLocation ?? '').match(/(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/)
	if (m) {
		const lat = Number(m[1])
		const lng = Number(m[2])
		if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng, zoom: 14 }
	}
	return INDIA
}

/** Metres between two points, near enough for a shop's delivery area. */
export function metresBetween(a: Point, b: Point): number {
	const r = 6371000
	const rad = Math.PI / 180
	const dLat = (b.lat - a.lat) * rad
	const dLng = (b.lng - a.lng) * rad
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
	return 2 * r * Math.asin(Math.sqrt(h))
}

/**
 * Whether the map's new centre is worth an address lookup. The engine allows a shopper 20 an hour
 * from OpenStreetMap's shared service, so a nudge of a few metres, or a second move straight after
 * one, waits: the address is looked up again on Confirm anyway.
 */
export function worthLookingUp(last: { at: Point; when: number } | null, next: Point, now: number): boolean {
	if (!last) return true
	return now - last.when >= 2500 && metresBetween(last.at, next) >= 15
}
