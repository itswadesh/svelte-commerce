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
		expect(locationProblem('unsupported')).toMatch(/Move the map/)
		expect(roundCoord(24.6538561234)).toBe(24.653856)
	})
})

// A stand-in for MapLibre: a map whose centre the test moves, as a shopper's finger would.
let fakeMap: any
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}))
vi.mock('maplibre-gl', () => ({
	default: {
		Map: class {
			center: { lat: number; lng: number }
			handlers: Record<string, () => void> = {}
			constructor(o: any) {
				this.center = { lng: o.center[0], lat: o.center[1] }
				fakeMap = this
				queueMicrotask(() => this.handlers.load?.())
			}
			on(e: string, f: () => void) {
				this.handlers[e] = f
			}
			getCenter() {
				return this.center
			}
			getZoom() {
				return 17
			}
			flyTo(o: any) {
				this.center = { lng: o.center[0], lat: o.center[1] }
				this.handlers.moveend?.()
			}
			remove() {}
		}
	}
}))
vi.mock('$app/state', () => ({ page: { data: { store: { mapLocation: '24.65, 77.31' } } } }))

describe('the button opens a map (D412)', () => {
	let geo: { getCurrentPosition: ReturnType<typeof vi.fn> }
	beforeEach(async () => {
		fromLocation.mockReset()
		fakeMap = null
		geo = { getCurrentPosition: vi.fn() }
		Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true })
		Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
	})

	const open = async (address: Record<string, unknown>) => {
		render(UseMyLocation, { props: { address, countries: ['IN'] } })
		await fireEvent.click(screen.getByRole('button', { name: /use my current location/i }))
		await waitFor(() => expect(fakeMap).toBeTruthy())
		await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm location' })).toBeEnabled())
	}

	it('opens at the phone’s location, and Confirm fills the address and keeps the spot under the pin', async () => {
		geo.getCurrentPosition.mockImplementation((ok) => ok({ coords: { latitude: 24.6538561, longitude: 77.3176372 } }))
		fromLocation.mockResolvedValue({ address_1: '12 Civil Lines Road', city: 'Lalitpur', state: 'Uttar Pradesh', zip: '284403', countryCode: 'IN', attribution: '© OpenStreetMap contributors' })
		const address: Record<string, unknown> = { firstName: 'Asha', address_1: '' }
		await open(address)
		await waitFor(() => expect(screen.getByText(/12 Civil Lines Road, Lalitpur, 284403/)).toBeInTheDocument())
		await fireEvent.click(screen.getByRole('button', { name: 'Confirm location' }))
		await waitFor(() => expect(screen.getByText(/Filled in from the map/)).toBeInTheDocument())
		expect(fromLocation).toHaveBeenCalledWith(24.653856, 77.317637)
		expect(screen.queryByTestId('map-pin-picker')).toBeNull()
		expect(screen.getByText(/OpenStreetMap contributors/)).toBeInTheDocument()
		expect(screen.getByText(/Your exact location goes with this address/)).toBeInTheDocument()
	})

	it('works with location refused: the shopper moves the map to their door', async () => {
		geo.getCurrentPosition.mockImplementation((_ok, fail) => fail({ code: 1 }))
		fromLocation.mockResolvedValue({ address_1: 'Rose Garden Colony', city: 'Bhubaneswar', countryCode: 'IN' })
		await open({ address_1: '' })
		expect(await screen.findByText(/permission was turned down/)).toBeInTheDocument()
		// It opened at the store's own pin, and the shopper drags it to their place.
		expect(fakeMap.getCenter()).toEqual({ lat: 24.65, lng: 77.31 })
		fakeMap.center = { lat: 20.2960612, lng: 85.8245049 }
		await fireEvent.click(screen.getByRole('button', { name: 'Confirm location' }))
		await waitFor(() => expect(screen.getByText(/Filled in from the map/)).toBeInTheDocument())
		expect(fromLocation).toHaveBeenLastCalledWith(20.296061, 85.824505)
	})

	it('keeps the spot when the address lookup fails', async () => {
		geo.getCurrentPosition.mockImplementation((ok) => ok({ coords: { latitude: 1.5, longitude: 2.5 } }))
		fromLocation.mockRejectedValue(new Error('down'))
		await open({ address_1: 'typed by hand' })
		await fireEvent.click(screen.getByRole('button', { name: 'Confirm location' }))
		await waitFor(() => expect(screen.getByText(/Your location is saved with the address/)).toBeInTheDocument())
	})

	it('"Type the address instead" closes the map and changes nothing', async () => {
		geo.getCurrentPosition.mockImplementation(() => {})
		const address: Record<string, unknown> = { address_1: 'typed by hand' }
		await open(address)
		await fireEvent.click(screen.getByRole('button', { name: /type the address instead/i }))
		expect(screen.queryByTestId('map-pin-picker')).toBeNull()
		expect(address).toEqual({ address_1: 'typed by hand' })
		expect(screen.queryByText(/Your exact location goes with this address/)).toBeNull()
	})
})

describe('when a move is worth an address lookup', () => {
	it('looks up the first spot, then only after a real move and a pause', async () => {
		const { worthLookingUp, startPoint } = await import('../src/lib/components/address/map-pin')
		const at = { lat: 20.29606, lng: 85.8245 }
		expect(worthLookingUp(null, at, 0)).toBe(true)
		expect(worthLookingUp({ at, when: 0 }, { lat: 20.2961, lng: 85.8245 }, 10000)).toBe(false) // 4 m
		expect(worthLookingUp({ at, when: 0 }, { lat: 20.2965, lng: 85.8245 }, 1000)).toBe(false) // too soon
		expect(worthLookingUp({ at, when: 0 }, { lat: 20.2965, lng: 85.8245 }, 3000)).toBe(true)
		expect(startPoint('https://www.google.com/maps/@20.29,85.82,17z')).toMatchObject({ lat: 20.29, lng: 85.82, zoom: 14 })
		expect(startPoint(undefined).zoom).toBe(4)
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
