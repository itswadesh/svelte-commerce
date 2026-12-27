import { beforeEach, describe, expect, it } from 'vitest'
import { CONSENT_KEY } from '$lib/consent'
import { checkoutMetadata } from '$lib/checkout/metadata'

beforeEach(() => {
	localStorage.clear()
	sessionStorage.clear()
})

describe('checkoutMetadata', () => {
	it('sends the shopper’s cookie choice with the order', () => {
		localStorage.setItem(CONSENT_KEY, JSON.stringify({ ad_storage: 'granted', analytics_storage: 'denied' }))
		expect(checkoutMetadata()).toEqual({ consent: { ad_storage: 'granted', analytics_storage: 'denied' } })
	})

	it('sends a later no as it is, so the next order records it', () => {
		localStorage.setItem(CONSENT_KEY, JSON.stringify({ ad_storage: 'granted', analytics_storage: 'granted' }))
		localStorage.setItem(CONSENT_KEY, JSON.stringify({ ad_storage: 'denied', analytics_storage: 'denied' }))
		expect(checkoutMetadata()?.consent).toEqual({ ad_storage: 'denied', analytics_storage: 'denied' })
	})

	it('sends no consent when the shopper never chose, or the choice cannot be read', () => {
		expect(checkoutMetadata()).toBeUndefined()
		localStorage.setItem(CONSENT_KEY, '{"ad_storage":"yes"}')
		expect(checkoutMetadata()).toBeUndefined()
	})

	it('keeps the table alongside the choice', () => {
		sessionStorage.setItem('gocommerce_table', '4')
		expect(checkoutMetadata()).toEqual({ table: '4' })
		localStorage.setItem(CONSENT_KEY, JSON.stringify({ ad_storage: 'denied', analytics_storage: 'granted' }))
		expect(checkoutMetadata()).toEqual({ table: '4', consent: { ad_storage: 'denied', analytics_storage: 'granted' } })
	})
})
