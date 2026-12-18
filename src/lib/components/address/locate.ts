/**
 * "Use my current location" at checkout (GoCommerce D410), the parts that are not the button:
 * what a refused or failed location says, and what a found address fills in.
 */

/** What to say for each way the browser can fail to give a location. The map still works without one (D412). */
export function locationProblem(code: number | 'unsupported'): string {
	switch (code) {
		case 'unsupported':
			return 'This browser cannot share its location here. Move the map to your place.'
		case 1:
			return 'Location permission was turned down. Move the map to your place, or allow it for this site in your browser settings.'
		case 3:
			return 'Finding your location took too long. Move the map to your place, or tap Find me near a window.'
		default:
			return 'Your location could not be found. Move the map to your place.'
	}
}

type Geo = Pick<Geolocation, 'getCurrentPosition'>

/**
 * The phone's position for Find me (owner, 15 Dec 2026: "Fix find me button"). GPS first; when it
 * finds nothing or takes too long (indoors, the usual case), the network's rougher fix, which
 * comes in a second or two, so the map still moves near the door instead of failing after 15
 * seconds of spinner. A refusal is final: asking again cannot change it.
 */
export function findPosition(geo: Geo): Promise<GeolocationPosition> {
	const ask = (options: PositionOptions) => new Promise<GeolocationPosition>((ok, fail) => geo.getCurrentPosition(ok, fail, options))
	return ask({ enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }).catch((err: GeolocationPositionError) => {
		if (err?.code === 1) throw err
		return ask({ enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 })
	})
}

/** A coordinate to six places, about ten centimetres: enough for a rider, no false precision. */
export const roundCoord = (n: number) => Math.round(n * 1e6) / 1e6

/** The address-service's answer: address_1, address_2, city, state, zip and countryCode, any of them. */
type Found = Record<string, unknown>

/**
 * The fields a found address fills. The shopper pressed the button, so the street, locality, city,
 * state and PIN come from their location — but only what the lookup actually found: an empty answer
 * never blanks a field the shopper typed. The country changes only to one the store delivers to.
 */
export function locatedFields(found: Found, countries: string[] = []): Record<string, string> {
	const out: Record<string, string> = {}
	for (const key of ['address_1', 'address_2', 'city', 'state', 'zip'] as const) {
		const v = String(found[key] ?? '').trim()
		if (v) out[key] = v
	}
	const cc = String(found.countryCode ?? '').trim().toUpperCase()
	if (cc && (!countries.length || countries.map((c) => c.toUpperCase()).includes(cc))) out.countryCode = cc
	return out
}
