import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte'

// The home page's delivery location bar (GoCommerce D413).

const list = vi.fn()
const fromLocation = vi.fn()
vi.mock('$lib/core/services', () => ({
	addressService: { list: (...a: unknown[]) => list(...a), fromLocation: (...a: unknown[]) => fromLocation(...a) }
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
