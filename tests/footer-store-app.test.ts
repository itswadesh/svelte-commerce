import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { page } from '$app/state'
import Footer from '$lib/components/common/footer.svelte'

const QR = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"/>')}`

describe('the footer’s Android app link', () => {
	afterEach(() => {
		cleanup()
		page.data = {}
	})

	it('is absent until the engine offers the app', () => {
		page.data = { store: { name: 'Acme' } }
		const { container } = render(Footer)
		expect(container.querySelector('a[href="/app.apk"]')).toBeNull()
		expect(container.textContent).not.toContain('Get our Android app')
	})

	it('is a direct download labelled "Download App Now", with the QR beside it', () => {
		page.data = { store: { name: 'Acme' }, storeApp: { version: '1.0.12', qr: QR } }
		const { container } = render(Footer)
		const link = container.querySelector<HTMLAnchorElement>('a[href="/app.apk"]')
		expect(link).not.toBeNull()
		expect(link!.textContent?.trim()).toBe('Download App Now')
		expect(link!.hasAttribute('download')).toBe(true)
		expect(container.querySelector('img[alt="QR code for our Android app"]')?.getAttribute('src')).toBe(QR)
		expect(container.textContent).toContain('Version 1.0.12. Android asks you to allow installs from this source')
	})

	it('keeps the link when the engine sent no QR', () => {
		page.data = { store: { name: 'Acme' }, storeApp: { version: null, qr: null } }
		const { container } = render(Footer)
		expect(container.querySelector('a[href="/app.apk"][download]')?.textContent?.trim()).toBe('Download App Now')
		expect(container.querySelector('img[alt="QR code for our Android app"]')).toBeNull()
	})
})
