import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte'

// The home page's delivery location bar (GoCommerce D413).

// jsdom has no Web Animations; the PIN note fades in, so give Svelte's transition an animation that ends.
Element.prototype.animate ??= function () {
	const a = { onfinish: null as null | (() => void), cancel() {}, currentTime: 0, effect: null }
	queueMicrotask(() => a.onfinish?.())
	return a as unknown as Animation
}

const list = vi.fn()
const fromLocation = vi.fn()
const lookupPostcode = vi.fn()
vi.mock('$lib/core/services', () => ({
	addressService: {
		list: (...a: unknown[]) => list(...a),
		fromLocation: (...a: unknown[]) => fromLocation(...a),
		lookupPostcode: (...a: unknown[]) => lookupPostcode(...a)
	}
}))
let user: any = null
vi.mock('$lib/core/stores/index.js', () => ({ getUserState: () => ({ hasLoaded: Promise.resolve(), get user() { return user } }) }))
const store: any = { plugins: { locationBar: { active: true } }, countries: [{ code: 'IN' }], mapLocation: '20.29, 85.82' }
vi.mock('$app/state', () => ({ page: { data: { get store() { return store } } } }))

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
			flyTo() {}
			remove() {}
		}
	}
}))

const lib = await import('../src/lib/delivery-location.svelte')
const { default: LocationBar } = await import('../src/lib/components/address/location-bar.svelte')
const { default: UseMyLocation } = await import('../src/lib/components/address/use-my-location.svelte')

beforeEach(() => {
	localStorage.clear()
	lib.deliverySpot.value = null
	lib.deliverySpot.loaded = false
	list.mockReset()
	fromLocation.mockReset()
	lookupPostcode.mockReset()
	user = null
	store.plugins.locationBar = { active: true }
	Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: vi.fn() }, configurable: true })
	Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
})

describe('the bar', () => {
	it('asks for a location, and the spot set on the map shows at once and is kept', async () => {
		fromLocation.mockResolvedValue({ address_1: 'Plot 21, Sample Street', address_2: 'Rose Garden Colony', city: 'Bhubaneswar', zip: '751001', countryCode: 'IN' })
		render(LocationBar)
		await fireEvent.click(screen.getByRole('button', { name: 'Set delivery location' }))
		await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm location' })).toBeEnabled())
		fakeMap.center = { lat: 20.2960612, lng: 85.8245049 }
		await fireEvent.click(screen.getByRole('button', { name: 'Confirm location' }))
		await waitFor(() => expect(screen.getByText('Rose Garden Colony')).toBeInTheDocument())
		expect(screen.getByText('Plot 21, Sample Street, Bhubaneswar, 751001')).toBeInTheDocument()
		expect(JSON.parse(localStorage.getItem('delivery-location')!)).toMatchObject({ lat: 20.296061, lng: 85.824505, zip: '751001' })
	})

	it('"Type the address instead" opens a form in the sheet rather than closing it, and keeps the typed address', async () => {
		lookupPostcode.mockResolvedValue({ city: 'Bhubaneswar', state: 'Odisha' })
		render(LocationBar)
		await fireEvent.click(screen.getByRole('button', { name: 'Set delivery location' }))
		await fireEvent.click(await screen.findByRole('button', { name: 'Type the address instead' }))
		expect(screen.getByTestId('map-pin-picker')).toBeInTheDocument()
		const form = screen.getByTestId('typed-address')
		expect(screen.getByLabelText('PIN code')).toHaveAttribute('inputmode', 'numeric')

		await fireEvent.input(screen.getByLabelText('House, flat or street'), { target: { value: '4 Home Lane' } })
		await fireEvent.input(screen.getByLabelText('PIN code'), { target: { value: '7510' } })
		await fireEvent.submit(form)
		expect(screen.getByText(/Enter a 6-digit PIN code/)).toBeInTheDocument()
		expect(localStorage.getItem('delivery-location')).toBeNull()

		await fireEvent.input(screen.getByLabelText('PIN code'), { target: { value: '751001' } })
		await waitFor(() => expect(screen.getByLabelText('City')).toHaveValue('Bhubaneswar'))
		await fireEvent.submit(form)
		await waitFor(() => expect(screen.getByText('4 Home Lane')).toBeInTheDocument())
		expect(JSON.parse(localStorage.getItem('delivery-location')!)).toEqual({ address_1: '4 Home Lane', city: 'Bhubaneswar', state: 'Odisha', zip: '751001', countryCode: 'IN' })
	})

	it('lets the shopper change the PIN found under the pin, and keeps theirs', async () => {
		fromLocation.mockResolvedValue({ address_1: 'Plot 21, Sample Street', city: 'Bhubaneswar', zip: '751001', countryCode: 'IN' })
		lookupPostcode.mockResolvedValue({ city: 'Cuttack', state: 'Odisha' })
		render(LocationBar)
		await fireEvent.click(screen.getByRole('button', { name: 'Set delivery location' }))
		await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm location' })).toBeEnabled())
		fakeMap.center = { lat: 20.2960612, lng: 85.8245049 }
		fakeMap.handlers.moveend()
		await fireEvent.click(await screen.findByRole('button', { name: 'Change PIN code 751001' }))
		const box = screen.getByRole('textbox', { name: 'PIN code' })
		expect(box).toHaveAttribute('inputmode', 'numeric')

		await fireEvent.input(box, { target: { value: 'abc' } })
		await fireEvent.submit(box.closest('form')!)
		expect(screen.getByText(/Enter a 6-digit PIN code/)).toBeInTheDocument()

		await fireEvent.input(box, { target: { value: '753001' } })
		await fireEvent.submit(box.closest('form')!)
		await waitFor(() => expect(screen.getByTestId('pin-shown')).toHaveTextContent('753001'))
		expect(lookupPostcode).toHaveBeenCalledWith({ country: 'IN', postcode: '753001' })
		await fireEvent.click(screen.getByRole('button', { name: 'Confirm location' }))
		await waitFor(() => expect(localStorage.getItem('delivery-location')).not.toBeNull())
		expect(JSON.parse(localStorage.getItem('delivery-location')!)).toMatchObject({ lat: 20.296061, zip: '753001', city: 'Cuttack' })
	})

	it('says nothing about delivery time', async () => {
		localStorage.setItem('delivery-location', JSON.stringify({ lat: 20.3, lng: 85.8, address_2: 'Rose Garden Colony', city: 'Bhubaneswar' }))
		const { container } = render(LocationBar)
		await waitFor(() => expect(screen.getByText('Rose Garden Colony')).toBeInTheDocument())
		expect(container.textContent).not.toMatch(/\bmin(ute)?s?\b|delivery in|\bETA\b|hour/i)
	})

	it('shows a signed-in shopper’s default saved address with a pin when this browser kept none', async () => {
		user = { role: 'USER' }
		list.mockResolvedValue({
			data: [
				{ address_1: '1 No Pin Road', city: 'Puri' },
				{ address_1: '9 Old Road', city: 'Cuttack', lat: 20.46, lng: 85.88 },
				{ address_1: '4 Home Lane', address_2: 'Saheed Nagar', city: 'Bhubaneswar', lat: 20.29, lng: 85.84, isPrimary: true }
			]
		})
		render(LocationBar)
		await waitFor(() => expect(screen.getByText('Saheed Nagar')).toBeInTheDocument())
	})
})

describe('checkout starts from it', () => {
	const kept = { lat: 20.29606, lng: 85.8245, address_1: 'Plot 21, Sample Street', address_2: 'Rose Garden Colony', city: 'Bhubaneswar', zip: '751001', countryCode: 'IN' }

	it('fills an empty address form, pin included', async () => {
		localStorage.setItem('delivery-location', JSON.stringify(kept))
		const address: Record<string, unknown> = { firstName: '', address_1: '' }
		render(UseMyLocation, { props: { address, countries: ['IN'] } })
		await waitFor(() => expect(screen.getByText(/Filled in from your delivery location/)).toBeInTheDocument())
		expect(address).toMatchObject({ address_1: 'Plot 21, Sample Street', city: 'Bhubaneswar', zip: '751001', lat: 20.29606, lng: 85.8245 })
	})

	it('leaves an address the shopper already has alone', () => {
		const address: Record<string, unknown> = { address_1: '12 MG Road', city: 'Puri' }
		expect(lib.fillFromSpot(address, kept)).toBe(false)
		expect(address).toEqual({ address_1: '12 MG Road', city: 'Puri' })
	})

	it('changes nothing for a store with the bar off', async () => {
		store.plugins.locationBar = { active: false }
		localStorage.setItem('delivery-location', JSON.stringify(kept))
		const address: Record<string, unknown> = { address_1: '' }
		render(UseMyLocation, { props: { address, countries: ['IN'] } })
		await Promise.resolve()
		expect(address).toEqual({ address_1: '' })
	})

	it('keeps no spot without a real pin', () => {
		expect(lib.asSpot({ lat: 'x', lng: 1 })).toBeNull()
		expect(lib.asSpot({ lat: 95, lng: 1 })).toBeNull()
		expect(lib.asSpot({ lat: 1, lng: 2, city: ' ', zip: '751001', extra: '<b>' })).toEqual({ lat: 1, lng: 2, zip: '751001' })
		// A typed address has no pin, and is a spot only with its PIN code.
		expect(lib.asSpot({ address_1: '4 Home Lane' })).toBeNull()
		expect(lib.asSpot({ address_1: '4 Home Lane', zip: '751001' })).toEqual({ address_1: '4 Home Lane', zip: '751001' })
	})

	it('fills a form from a typed address without inventing a pin', () => {
		const address: Record<string, unknown> = { address_1: '' }
		expect(lib.fillFromSpot(address, { address_1: '4 Home Lane', zip: '751001' })).toBe(true)
		expect(address).toEqual({ address_1: '4 Home Lane', zip: '751001' })
	})
})

describe('where it sits', () => {
	it('comes right after the header, so the order is header, bar, then the home page (category row first)', async () => {
		const { readFileSync } = await import('node:fs')
		const layout = readFileSync('src/routes/(www)/+layout.svelte', 'utf8')
		const nav = layout.indexOf('<Nav />')
		const bar = layout.indexOf('<LocationBar />')
		expect(nav).toBeGreaterThan(0)
		expect(bar).toBeGreaterThan(nav)
		expect(bar).toBeLessThan(layout.indexOf('{@render children()}'))
	})
})

// Owner, 15 Dec 2026: "Fix find me button after I click set delivery location button at homepage
// of all in one store". Indoors GPS timed out after 15 s of spinner, and a refused location only
// changed a grey line that stayed the same on every later tap, so Find me looked dead.
describe('Find me', () => {
	const pos = (lat: number, lng: number) => ({ coords: { latitude: lat, longitude: lng } }) as GeolocationPosition
	// Answers each getCurrentPosition call in turn: a position, or an error code.
	const geo = (...answers: (GeolocationPosition | number)[]) => {
		const getCurrentPosition = vi.fn((ok: PositionCallback, fail: PositionErrorCallback, _o?: PositionOptions) => {
			const a = answers.shift()
			if (typeof a === 'number') fail({ code: a } as GeolocationPositionError)
			else if (a) ok(a)
		})
		Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true })
		return getCurrentPosition
	}

	it('falls back to the network’s fix when GPS finds nothing or is slow, and takes no for an answer', async () => {
		const { findPosition } = await import('../src/lib/components/address/locate')
		const slow = geo(3, pos(20.3, 85.8))
		await expect(findPosition(navigator.geolocation)).resolves.toMatchObject({ coords: { latitude: 20.3 } })
		expect(slow.mock.calls.map((c) => c[2]?.enableHighAccuracy)).toEqual([true, false])

		const refused = geo(1, pos(1, 1))
		await expect(findPosition(navigator.geolocation)).rejects.toMatchObject({ code: 1 })
		expect(refused).toHaveBeenCalledTimes(1)
	})

	it('moves the map to the phone when tapped, even after GPS times out', async () => {
		geo(1)
		render(LocationBar)
		await fireEvent.click(screen.getByRole('button', { name: 'Set delivery location' }))
		await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm location' })).toBeEnabled())
		// Refused while opening: a quiet line, not an alarm the shopper did not ask for.
		expect(screen.queryByTestId('find-me-problem')).toBeNull()
		expect(screen.getByText(/Location permission was turned down/)).toBeInTheDocument()

		fakeMap.flyTo = vi.fn()
		geo(3, pos(20.2961, 85.8245))
		await fireEvent.click(screen.getByTestId('find-me'))
		await waitFor(() => expect(fakeMap.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [85.8245, 20.2961] })))
		expect(screen.getByText('Move the map if the pin is not on your door.')).toBeInTheDocument()
	})

	it('says plainly why it could not, on every tap', async () => {
		geo(pos(20.2961, 85.8245))
		render(LocationBar)
		await fireEvent.click(screen.getByRole('button', { name: 'Set delivery location' }))
		await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm location' })).toBeEnabled())

		geo(1)
		await fireEvent.click(screen.getByTestId('find-me'))
		const first = await screen.findByTestId('find-me-problem')
		expect(first).toHaveTextContent('Location permission was turned down')
		expect(first).toHaveAttribute('role', 'alert')

		geo(1)
		await fireEvent.click(screen.getByTestId('find-me'))
		// A new box each try, so a screen reader and the eye both hear it again.
		await waitFor(() => expect(screen.getByTestId('find-me-problem')).not.toBe(first))
		expect(screen.getByTestId('find-me')).toHaveTextContent('Find me')
	})
})
