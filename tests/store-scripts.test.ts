import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { fillOrderCode, runThankYouCode, splitHeaderCode } from '../src/lib/store-scripts'
import { saveConsent } from '$lib/consent'

const { default: StoreHeaderCode } = await import('$lib/components/common/store-header-code.svelte')

describe('fillOrderCode', () => {
	it('fills the order number, total and currency', () => {
		const html = `<script>goaffpro("{{order_number}}", {{ total }}, '{{currency}}', "{{order_id}}")</script>`
		expect(fillOrderCode(html, { orderNo: 'IG-1042', total: 1499, currency: 'inr' })).toBe(
			`<script>goaffpro("IG-1042", 1499.00, 'INR', "IG-1042")</script>`
		)
	})
	it('keeps a value from breaking out of a script string', () => {
		const out = fillOrderCode(`<script>t("{{order_number}}")</script>`, { orderNo: '1"</script><img src=x onerror=alert(1)>' })
		expect(out).toBe(`<script>t("1scriptimgsrcxonerroralert1")</script>`)
	})
	it('leaves a total it cannot read empty', () => {
		expect(fillOrderCode('{{total}}', { total: 'abc' })).toBe('')
	})
})

describe('the store’s header code and consent', () => {
	const VERIFY = '<meta name="google-site-verification" content="abc123" />'
	const PIXEL = `<script>window.__pixel = (window.__pixel || 0) + 1</script><noscript><img src="https://www.facebook.com/tr?id=1" /></noscript>`

	it('keeps only inert tags for the server, and holds everything that can run', () => {
		const { inert, code } = splitHeaderCode(`${VERIFY}\n<link rel="preconnect" href="https://example.com">\n<!-- Meta -->\n${PIXEL}\n<iframe src="https://x.example"></iframe>`)
		expect(inert).toContain('google-site-verification')
		// A preconnect opens a connection to another site: it waits too.
		expect(inert).not.toContain('preconnect')
		expect(code).toContain('<link rel="preconnect"')
		expect(inert).not.toMatch(/<script|<noscript|<iframe|<img/)
		expect(code).toContain('<script>')
		expect(code).toContain('<noscript>')
		expect(code).toContain('<iframe')
		expect(code).not.toContain('google-site-verification')
	})

	it('an inert-looking tag with an event handler is code', () => {
		const { inert, code } = splitHeaderCode('<link rel="stylesheet" href="/x.css" onload="track()">')
		expect(inert).toBe('')
		expect(code).toContain('onload')
	})

	it('verification tags alone leave no code to wait for', () => {
		expect(splitHeaderCode(VERIFY).code).toBe('')
		expect(splitHeaderCode(null)).toEqual({ inert: '', code: '' })
	})

	it('runs nothing before a yes to marketing, and runs once allowed', async () => {
		localStorage.clear()
		document.head.innerHTML = ''
		delete (window as any).__pixel
		delete (window as any).__storeHeaderCodeRan
		render(StoreHeaderCode, { code: splitHeaderCode(PIXEL).code })
		await tick()
		expect(document.head.querySelector('script')).toBeNull()
		saveConsent({ ad_storage: 'denied', analytics_storage: 'granted' })
		await tick()
		expect(document.head.querySelector('script')).toBeNull()
		saveConsent({ ad_storage: 'granted', analytics_storage: 'granted' })
		await tick()
		expect(document.head.querySelector('script')?.textContent).toContain('__pixel')
	})

	it('thank-you code runs only for a shopper who already allowed marketing', () => {
		localStorage.clear()
		document.body.innerHTML = ''
		const html = '<div id="thanks">{{order_number}}</div>'
		runThankYouCode(html, { orderNo: 'GC-1' })
		expect(document.getElementById('thanks')).toBeNull()
		saveConsent({ ad_storage: 'granted', analytics_storage: 'denied' })
		runThankYouCode(html, { orderNo: 'GC-1' })
		expect(document.getElementById('thanks')?.textContent).toBe('GC-1')
		// A later choice in the banner on the same page does not run it twice.
		runThankYouCode(html, { orderNo: 'GC-1' })
		expect(document.querySelectorAll('#thanks')).toHaveLength(1)
	})
})
