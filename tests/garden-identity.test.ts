import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/svelte'
import GardenFooter from '../src/lib/theme/garden-bazaar/GardenFooter.svelte'
import GardenNav from '../src/lib/theme/garden-bazaar/GardenNav.svelte'
import { gardenIdentity, withoutStoreName, wordmark } from '$lib/theme/garden-bazaar/garden.js'

const GAMLA = /gamla|virajsanchi|07BDTPK9440H1Z1|harphool|110043|9015|support@gamlabazaar/i

describe('Garden Bazaar shows the active store, not Gamla Bazaar', () => {
	it("draws another store's own details", () => {
		const id = gardenIdentity({
			name: 'ShopNx Demo',
			description: 'Clothes for every day.',
			businessLegalName: 'Misiki Technologies LLP',
			businessTaxId: '21ABCDE1234F1Z5',
			businessEmail: 'hi@shopnx.in',
			businessPhone: '9876543210',
			businessCountry: 'IN',
			address: { street: 'Plot 4', city: 'Bhubaneswar', state: 'Odisha', pincode: '751024', country: 'IN' }
		})
		expect(id).toMatchObject({
			name: 'ShopNx Demo',
			mark: ['ShopNx ', 'Demo'],
			tagline: 'Clothes for every day.',
			legalName: 'Misiki Technologies LLP',
			taxId: '21ABCDE1234F1Z5',
			email: 'hi@shopnx.in',
			phone: { label: '+91 98765 43210', href: 'tel:+919876543210' },
			address: ['Plot 4', 'Bhubaneswar, Odisha 751024', 'India']
		})
		expect(JSON.stringify(id)).not.toMatch(GAMLA)
	})

	it('draws nothing a store has not set, and never a Gamla Bazaar fallback', () => {
		const id = gardenIdentity({})
		expect(id).toEqual({ name: '', mark: ['', ''], tagline: '', legalName: '', taxId: '', email: '', phone: null, address: [] })
		expect(gardenIdentity(null).phone).toBeNull()
		// A country alone is no address, and a legal name equal to the shop's name is not repeated.
		expect(gardenIdentity({ name: 'Acme', businessLegalName: 'acme', address: { country: 'IN' } })).toMatchObject({ legalName: '', address: [] })
		expect(gardenIdentity({ businessEmail: 'not an email', businessPhone: '12' })).toMatchObject({ email: '', phone: null })
	})

	it("keeps Gamla Bazaar's own store looking as it does, from its own record", () => {
		const id = gardenIdentity({ name: 'GamlaBazaar', businessPhone: '+919015738715', businessEmail: 'support@gamlabazaar.com', businessCountry: 'IN' })
		expect(id.mark).toEqual(['Gamla', 'Bazaar'])
		expect(id.phone?.href).toBe('tel:+919015738715')
	})

	it('splits the wordmark at the last word or camel-case join', () => {
		expect(wordmark('Garden Bazaar')).toEqual(['Garden ', 'Bazaar'])
		expect(wordmark('Acme')).toEqual(['Acme', ''])
	})

	it("strips the store's own name, not Gamla Bazaar's, from product titles", () => {
		expect(withoutStoreName('Gamla Bazaar Hanging Pot', 'GamlaBazaar')).toBe('Hanging Pot')
		expect(withoutStoreName('ShopNx Demo Kurta', 'ShopNx Demo')).toBe('Kurta')
		expect(withoutStoreName('Gamla Bazaar Hanging Pot', 'ShopNx Demo')).toBe('Gamla Bazaar Hanging Pot')
		expect(withoutStoreName('Kurta', '')).toBe('Kurta')
	})
})

const state = vi.hoisted(() => ({ page: { data: {} as Record<string, any>, url: new URL('http://shop.test/') } }))
vi.mock('$app/state', () => state)

describe('the Garden Bazaar header and footer', () => {
	it("render another store's own details", () => {
		state.page.data = { store: { name: 'ShopNx Demo', businessEmail: 'hi@shopnx.in', businessCountry: 'IN', address: { state: 'Odisha', pincode: '770039', country: 'IN' } } }
		const html = render(GardenFooter).container.innerHTML + render(GardenNav).container.innerHTML
		expect(html).toContain('ShopNx Demo home')
		expect(html).toContain('mailto:hi@shopnx.in')
		expect(html).toContain('Odisha 770039, India')
		expect(document.querySelector('.footerTail')?.textContent).toBe(`© ${new Date().getFullYear()} ShopNx Demo. All rights reserved.`)
		expect(html).not.toMatch(GAMLA)
	})

	it('write the legal line from the store record, each part spaced', () => {
		state.page.data = {
			store: { name: 'Acme', businessLegalName: 'Acme Pvt Ltd', businessTaxId: '21ABCDE1234F1Z5', businessEmail: 'a@acme.in', businessPhone: '+919876543210', businessCountry: 'IN' }
		}
		render(GardenFooter)
		expect(document.querySelector('.storePolicyFooter p')?.textContent).toBe('Acme Pvt Ltd · GSTIN 21ABCDE1234F1Z5a@acme.in · +91 98765 43210')
	})

	it('render none of Gamla Bazaar for a store with no details', () => {
		state.page.data = { store: {} }
		const html = render(GardenFooter).container.innerHTML + render(GardenNav).container.innerHTML
		expect(html).not.toMatch(GAMLA)
		expect(html).not.toMatch(/GSTIN|mailto:|tel:/)
	})
})
