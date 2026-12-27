import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { consentAllows, parseConsent, saveConsent, whenAllowed } from '$lib/consent'
import { klaviyoIdentify, klaviyoTrackViewedProduct } from '$lib/klaviyo'

vi.mock('$lib/core/stores/index.js', () => ({
	getUserState: () => ({ user: { email: 'shopper@example.com', firstName: 'Asha', lastName: 'K', phone: '+919800000000' } })
}))

const { default: KlaviyoConsent } = await import('$lib/components/common/klaviyo-consent.svelte')

const w = window as any
const KLAVIYO = { plugins: { klaviyo: { active: true, publicKey: 'AbC123' } } }
const klaviyoScripts = () => [...document.querySelectorAll('script')].filter((s) => s.id === 'klaviyo-shim' || s.src.includes('klaviyo'))

beforeEach(() => {
	localStorage.clear()
	document.head.innerHTML = ''
	delete w.klaviyo
	delete w._klOnsite
	w.dataLayer = []
	w.gtag = function () {
		w.dataLayer.push(arguments)
	}
})

describe('the consent state', () => {
	it('is a no until the shopper says yes, wherever they are', () => {
		expect(parseConsent(null)).toBeNull()
		expect(consentAllows('ad_storage', null)).toBe(false)
		expect(consentAllows('analytics_storage', '')).toBe(false)
		expect(consentAllows('analytics_storage', '{broken')).toBe(false)
		// Half a choice, or one in another shape, is no choice: the banner asks again.
		expect(parseConsent(JSON.stringify({ ad_storage: 'granted', analytics_storage: 'maybe' }))).toBeNull()
		expect(parseConsent('{}')).toBeNull()
	})

	it('a saved choice is kept, handed to Google and announced', () => {
		const heard = vi.fn()
		window.addEventListener('consentchange', (e) => heard((e as CustomEvent).detail), { once: true })
		saveConsent({ ad_storage: 'denied', analytics_storage: 'granted' })
		expect(JSON.parse(localStorage.getItem('user_consent')!)).toEqual({ ad_storage: 'denied', analytics_storage: 'granted' })
		expect(heard).toHaveBeenCalledWith({ ad_storage: 'denied', analytics_storage: 'granted' })
		const update = [...w.dataLayer].map((a: IArguments) => [...a]).find((c) => c[0] === 'consent')
		expect(update).toEqual([
			'consent',
			'update',
			expect.objectContaining({ ad_storage: 'denied', ad_user_data: 'denied', analytics_storage: 'granted' })
		])
	})

	it('whenAllowed starts on a yes and hears a yes taken back', () => {
		const start = vi.fn()
		const withdrawn = vi.fn()
		const stop = whenAllowed('ad_storage', start, withdrawn)
		expect(start).not.toHaveBeenCalled()
		saveConsent({ ad_storage: 'denied', analytics_storage: 'granted' })
		expect(start).not.toHaveBeenCalled()
		saveConsent({ ad_storage: 'granted', analytics_storage: 'granted' })
		expect(start).toHaveBeenCalledOnce()
		saveConsent({ ad_storage: 'denied', analytics_storage: 'denied' })
		expect(withdrawn).toHaveBeenCalledOnce()
		stop()
	})
})

describe('Klaviyo', () => {
	it('queues nothing about the shopper before marketing is allowed', () => {
		klaviyoIdentify({ email: 'shopper@example.com', phone: '+919800000000' })
		klaviyoTrackViewedProduct({ id: 'p1', title: 'Ring', price: 100 })
		expect(w._klOnsite).toBeUndefined()
		saveConsent({ ad_storage: 'granted', analytics_storage: 'denied' })
		klaviyoIdentify({ email: 'shopper@example.com' })
		expect(w._klOnsite).toHaveLength(1)
	})

	it('injects no script and identifies no one before consent, and loads once allowed', async () => {
		render(KlaviyoConsent, { storeData: KLAVIYO })
		await tick()
		window.dispatchEvent(new Event('pointerdown'))
		await tick()
		expect(klaviyoScripts()).toEqual([])
		expect(w._klOnsite).toBeUndefined()

		saveConsent({ ad_storage: 'granted', analytics_storage: 'denied' })
		await tick()
		await tick()
		expect(document.getElementById('klaviyo-shim')).not.toBeNull()
		// The signed-in shopper is identified only now.
		const queued = (w._klOnsite ?? []).map((a: unknown[]) => a[0])
		expect(queued).toContain('identify')
		window.dispatchEvent(new Event('pointerdown'))
		await tick()
		expect(document.querySelector('script[src="https://static.klaviyo.com/onsite/js/AbC123/klaviyo.js"]')).not.toBeNull()
	})

	it('analytics consent alone is not enough: Klaviyo is marketing', async () => {
		localStorage.setItem('user_consent', JSON.stringify({ ad_storage: 'denied', analytics_storage: 'granted' }))
		render(KlaviyoConsent, { storeData: KLAVIYO })
		await tick()
		expect(klaviyoScripts()).toEqual([])
	})
})

afterEach(() => {
	document.cookie = '__kla_id=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

describe('a yes taken back', () => {
	it('removes the cookies the tags left, by kind, and keeps the store’s own', () => {
		document.cookie = '_fbp=fb.1.123.456; path=/'
		document.cookie = '_ga=GA1.1.1.1; path=/'
		document.cookie = 'litekart_store_id=s1; path=/'
		saveConsent({ ad_storage: 'denied', analytics_storage: 'granted' })
		expect(document.cookie).not.toContain('_fbp')
		expect(document.cookie).toContain('_ga=')
		expect(document.cookie).toContain('litekart_store_id=s1')
		saveConsent({ ad_storage: 'denied', analytics_storage: 'denied' })
		expect(document.cookie).not.toContain('_ga=')
		document.cookie = 'litekart_store_id=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
	})
})

describe('another tab', () => {
	it('a yes taken back in another tab reaches this one, and an unreadable choice is a no', () => {
		const heard = vi.fn()
		window.addEventListener('consentchange', (e) => heard((e as CustomEvent).detail))
		window.dispatchEvent(
			new StorageEvent('storage', { key: 'user_consent', newValue: JSON.stringify({ ad_storage: 'denied', analytics_storage: 'granted' }) })
		)
		expect(heard).toHaveBeenLastCalledWith({ ad_storage: 'denied', analytics_storage: 'granted' })
		window.dispatchEvent(new StorageEvent('storage', { key: 'user_consent', newValue: '{broken' }))
		expect(heard).toHaveBeenLastCalledWith({ ad_storage: 'denied', analytics_storage: 'denied' })
		window.dispatchEvent(new StorageEvent('storage', { key: 'cart', newValue: 'x' }))
		expect(heard).toHaveBeenCalledTimes(2)
	})

	it('stops Klaviyo in this tab when the other tab says no', async () => {
		localStorage.setItem('user_consent', JSON.stringify({ ad_storage: 'granted', analytics_storage: 'granted' }))
		const { unmount } = render(KlaviyoConsent, { storeData: KLAVIYO })
		await tick()
		expect(document.getElementById('klaviyo-shim')).not.toBeNull()
		// The other tab saves its no (the browser shares the storage) and tells this one.
		const no = JSON.stringify({ ad_storage: 'denied', analytics_storage: 'denied' })
		localStorage.setItem('user_consent', no)
		window.dispatchEvent(new StorageEvent('storage', { key: 'user_consent', newValue: no }))
		await tick()
		// klaviyo.js had not loaded yet, so there is no reload; from now on nothing is queued.
		window.dispatchEvent(new Event('pointerdown'))
		await tick()
		expect(document.querySelector('script[src*="static.klaviyo.com"]')).toBeNull()
		delete w._klOnsite
		klaviyoIdentify({ email: 'shopper@example.com' })
		expect(w._klOnsite).toBeUndefined()
		unmount()
	})
})
