import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte'
import { locatedFields, locationProblem, roundCoord } from '../src/lib/components/address/locate'
import UseMyLocation from '../src/lib/components/address/use-my-location.svelte'

// "Use my current location" at checkout (GoCommerce D410).

// jsdom has no Web Animations; Svelte's fade needs one that finishes.
if (!Element.prototype.animate) {
	Element.prototype.animate = function () {
		const a: any = { cancel() {}, finished: Promise.resolve(), onfinish: null }
		queueMicrotask(() => a.onfinish?.())
		return a
	} as any
}

const fromLocation = vi.fn()
vi.mock('$lib/core/services', () => ({ addressService: { fromLocation: (...a: unknown[]) => fromLocation(...a) } }))

describe('what a location fills', () => {
	it('fills only what the lookup found, and a country the store delivers to', () => {
		expect(locatedFields({ address_1: '12 Civil Lines Road', address_2: '', city: 'Lalitpur', state: 'Uttar Pradesh', zip: '284403', countryCode: 'in' }, ['IN'])).toEqual({
			address_1: '12 Civil Lines Road',
			city: 'Lalitpur',
			state: 'Uttar Pradesh',
			zip: '284403',
			countryCode: 'IN'
		})
		expect(locatedFields({ city: 'Dubai', countryCode: 'AE' }, ['IN'])).toEqual({ city: 'Dubai' })
	})

	it('says plainly why there is no location', () => {
		expect(locationProblem(1)).toMatch(/permission was turned down/)
		expect(locationProblem(3)).toMatch(/took too long/)
		expect(locationProblem('unsupported')).toMatch(/Type the address/)
		expect(roundCoord(24.6538561234)).toBe(24.653856)
	})
})

describe('the button', () => {
	let geo: { getCurrentPosition: ReturnType<typeof vi.fn> }
	beforeEach(async () => {
		fromLocation.mockReset()
		geo = { getCurrentPosition: vi.fn() }
		Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true })
		Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
	})

	const mount = async (address: Record<string, unknown>) => {
		render(UseMyLocation, { props: { address, countries: ['IN'] } })
		await fireEvent.click(screen.getByRole('button', { name: /use my current location/i }))
	}

	it('fills the address from the phone and keeps the exact spot', async () => {
		geo.getCurrentPosition.mockImplementation((ok) => ok({ coords: { latitude: 24.6538561, longitude: 77.3176372 } }))
		fromLocation.mockResolvedValue({ address_1: '12 Civil Lines Road', city: 'Lalitpur', state: 'Uttar Pradesh', zip: '284403', countryCode: 'IN', attribution: '© OpenStreetMap contributors' })
		const address: Record<string, unknown> = { firstName: 'Asha', address_1: '' }
		await mount(address)
		await waitFor(() => expect(screen.getByText(/Filled in from your location/)).toBeInTheDocument())
		expect(fromLocation).toHaveBeenCalledWith(24.653856, 77.317637)
		expect(screen.getByText(/OpenStreetMap contributors/)).toBeInTheDocument()
		expect(screen.getByText(/Your exact location goes with this address/)).toBeInTheDocument()
	})

	it('keeps the location when the lookup fails, and the form stays the shopper’s', async () => {
		geo.getCurrentPosition.mockImplementation((ok) => ok({ coords: { latitude: 1.5, longitude: 2.5 } }))
		fromLocation.mockRejectedValue(new Error('down'))
		await mount({ address_1: 'typed by hand' })
		await waitFor(() => expect(screen.getByText(/Your location is saved with the address/)).toBeInTheDocument())
	})

	it('explains a refused permission and changes nothing', async () => {
		geo.getCurrentPosition.mockImplementation((_ok, fail) => fail({ code: 1 }))
		await mount({ address_1: '' })
		expect(await screen.findByText(/permission was turned down/)).toBeInTheDocument()
		expect(fromLocation).not.toHaveBeenCalled()
		expect(screen.queryByText(/Your exact location goes with this address/)).toBeNull()
	})
})

describe('the page may ask for a location (D410)', () => {
	it('allows geolocation for the store itself and nothing embedded in it', async () => {
		const { readFileSync } = await import('node:fs')
		const headers = readFileSync('src/lib/server/security-headers.ts', 'utf8')
		expect(headers).toMatch(/geolocation=\(self\)/)
		expect(headers).not.toMatch(/geolocation=\(\)/)
	})
})

describe('every delivery address form offers it (D410)', () => {
	it('sits on each form that asks for an address line, the signed-in "Add new address" included', async () => {
		const { readFileSync, readdirSync, statSync } = await import('node:fs')
		const { join } = await import('node:path')
		const walk = (d: string): string[] =>
			readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : n.endsWith('.svelte') ? [join(d, n)] : []))
		const forms = walk('src').filter((f) => /name="address_1"/.test(readFileSync(f, 'utf8')))
		expect(forms.length).toBeGreaterThanOrEqual(2)
		for (const f of forms) expect(readFileSync(f, 'utf8'), f).toMatch(/<UseMyLocation\b/)
	})
})
