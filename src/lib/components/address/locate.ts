/**
 * "Use my current location" at checkout (GoCommerce D410), the parts that are not the button:
 * what a refused or failed location says, and what a found address fills in.
 */

/** What to say for each way the browser can fail to give a location. */
export function locationProblem(code: number | 'unsupported'): string {
	switch (code) {
		case 'unsupported':
			return 'This browser cannot share its location here. Type the address instead.'
		case 1:
			return 'Location permission was turned down. Allow it for this site in your browser settings, or type the address.'
		case 3:
			return 'Finding your location took too long. Try again outside or near a window, or type the address.'
		default:
			return 'Your location could not be found. Type the address instead.'
	}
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
