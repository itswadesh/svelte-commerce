import { describe, it, expect, vi, beforeEach } from 'vitest'
import { forgetStoreApps, storeApp, storeAppDownload, storeAppOffer } from '$lib/server/store-app'
import { env } from '$env/dynamic/public'
import { GET } from '../src/routes/app.apk/+server'

const QR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29"><rect width="29" height="29" fill="#fff"/></svg>'

const apk = (headers: Record<string, string> = {}) =>
	new Response(new Uint8Array([0x50, 0x4b, 3, 4]), {
		status: 200,
		headers: {
			'content-type': 'application/vnd.android.package-archive',
			'content-disposition': 'attachment; filename="acme.apk"',
			'content-length': '4',
			'cache-control': 'public, max-age=300',
			'set-cookie': 'engine=1',
			...headers
		}
	})

const routeEvent = (href: string) => ({ url: new URL(href) }) as Parameters<typeof GET>[0]

describe('the /app.apk route', () => {
	beforeEach(() => {
		delete env.PUBLIC_GOCOMMERCE_API_URL
		vi.unstubAllGlobals()
	})

	it('is a 404 on a storefront with no GoCommerce engine', async () => {
		const fetchSpy = vi.fn()
		vi.stubGlobal('fetch', fetchSpy)
		const res = await GET(routeEvent('https://shop.example.com/app.apk'))
		expect(res.status).toBe(404)
		expect(fetchSpy).not.toHaveBeenCalled()
	})

	it('asks the engine for the host’s store and streams the file through', async () => {
		env.PUBLIC_GOCOMMERCE_API_URL = 'https://engine.example.com/'
		const fetchSpy = vi.fn(async () => apk())
		vi.stubGlobal('fetch', fetchSpy)
		const res = await GET(routeEvent('https://shop.example.com/app.apk'))
		const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit]
		expect(url).toBe('https://engine.example.com/x/store-app/app.apk')
		expect(new Headers(init.headers).get('x-store')).toBe('shop.example.com')
		expect(res.status).toBe(200)
		expect(res.headers.get('content-type')).toBe('application/vnd.android.package-archive')
		expect(res.headers.get('content-disposition')).toBe('attachment; filename="acme.apk"')
		expect(res.headers.get('content-length')).toBe('4')
		expect(res.headers.get('cache-control')).toBe('public, max-age=300')
		expect(res.headers.get('set-cookie')).toBeNull()
		expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([0x50, 0x4b, 3, 4]))
	})
})

describe('storeAppDownload', () => {
	it('passes the engine’s 404 on as a plain 404', async () => {
		const res = await storeAppDownload('https://e', 'acme', async () => Response.json({ error: 'no build' }, { status: 404 }))
		expect(res.status).toBe(404)
		expect(res.headers.get('content-type')).toMatch(/^text\/plain/)
		expect(res.headers.get('cache-control')).toBe('no-store')
	})

	it('answers 502 when the engine cannot be reached', async () => {
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
		const res = await storeAppDownload('https://e', 'acme', async () => {
			throw new TypeError('fetch failed')
		})
		expect(res.status).toBe(502)
		spy.mockRestore()
	})

	it('follows a redirect to storage and names the file when storage does not', async () => {
		let init: RequestInit | undefined
		const res = await storeAppDownload('https://e', 'acme', async (_url, i) => {
			init = i
			return new Response(new Uint8Array([1]), { headers: { 'content-type': 'application/octet-stream' } })
		})
		expect(init?.redirect).toBe('follow')
		expect(res.headers.get('content-type')).toBe('application/vnd.android.package-archive')
		expect(res.headers.get('content-disposition')).toBe('attachment; filename="acme.apk"')
	})
})

describe('storeAppOffer', () => {
	it('offers nothing unless the app is available and the footer switch is on', () => {
		expect(storeAppOffer(null)).toBeNull()
		expect(storeAppOffer({ available: false, footer: true })).toBeNull()
		expect(storeAppOffer({ available: true, footer: false })).toBeNull()
		expect(storeAppOffer({ available: 'true', footer: true })).toBeNull()
	})

	it('turns the engine’s QR into a data: image and keeps the version', () => {
		const offer = storeAppOffer({ available: true, footer: true, url: 'https://acme.example/app.apk', version: '1.0.12', qr_svg: QR })
		expect(offer?.version).toBe('1.0.12')
		expect(offer?.qr).toBe(`data:image/svg+xml,${encodeURIComponent(QR)}`)
	})

	it('reads the fields inside the engine’s data envelope', () => {
		expect(storeAppOffer({ data: { available: true, footer: true, version: '1.0.12', qr_svg: QR } })?.version).toBe('1.0.12')
		expect(storeAppOffer({ data: { available: true, footer: false } })).toBeNull()
	})

	it('drops a QR that is not an SVG and a version that is not one', () => {
		const offer = storeAppOffer({ available: true, footer: true, version: '<b>1</b>', qr_svg: '<script>alert(1)</script>' })
		expect(offer).toEqual({ version: null, qr: null })
	})
})

describe('storeApp', () => {
	beforeEach(() => forgetStoreApps())

	it('asks nothing without an engine or a store', async () => {
		const fetchFn = vi.fn()
		expect(await storeApp(undefined, 'acme', fetchFn)).toBeNull()
		expect(await storeApp('https://e', undefined, fetchFn)).toBeNull()
		expect(fetchFn).not.toHaveBeenCalled()
	})

	it('reads the store’s status once a minute', async () => {
		const fetchFn = vi.fn(async () => Response.json({ data: { available: true, footer: true, version: '2.0.0', qr_svg: QR } }))
		const first = await storeApp('https://e/', 'acme', fetchFn as unknown as typeof fetch)
		await storeApp('https://e/', 'acme', fetchFn as unknown as typeof fetch)
		expect(first?.version).toBe('2.0.0')
		expect(fetchFn).toHaveBeenCalledTimes(1)
		const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
		expect(url).toBe('https://e/x/store-app')
		expect(new Headers(init.headers).get('x-store')).toBe('acme')
		expect(init.signal).toBeInstanceOf(AbortSignal)
	})

	it('shows nothing when the module is missing or the engine fails', async () => {
		expect(await storeApp('https://e', 'a', async () => Response.json({}, { status: 404 }))).toBeNull()
		expect(
			await storeApp('https://e', 'b', async () => {
				throw new Error('down')
			})
		).toBeNull()
	})
})
