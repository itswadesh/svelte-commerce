import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { pageKey } from '$lib/server/html-cache'
import {
	THEME_PREVIEW_COOKIE,
	endThemePreview,
	previewThemeSettings,
	startThemePreview,
	themePreviewFrom,
	themePreviewKey
} from '$lib/server/theme-preview'

const KEY = 'Ab3_-xYz0123456789abcdefGHIJKLMN' // 32 characters, as the engine writes them

// Kit's serialize, close enough to read back what was set.
const cookies = {
	serialize: (name: string, value: string, o: { maxAge?: number; httpOnly?: boolean; secure?: boolean; sameSite?: string; path?: string }) =>
		[`${name}=${value}`, `Path=${o.path}`, `Max-Age=${o.maxAge}`, o.httpOnly ? 'HttpOnly' : '', o.secure ? 'Secure' : '', `SameSite=${o.sameSite}`]
			.filter(Boolean)
			.join('; ')
}
const start = (url: string, method = 'GET') => startThemePreview({ url: new URL(url), request: new Request(url, { method }), cookies: cookies as never })

describe('a theme preview kept for the whole visit', () => {
	it('keeps a well-formed key in a cookie of this browser alone and sends it on to the clean address', () => {
		const res = start(`https://a.shopnx.in/?preview=${KEY}&theme_preview=${KEY}`)!
		expect(res.status).toBe(303)
		expect(res.headers.get('location')).toBe(`/?preview=${KEY}`)
		const set = res.headers.get('set-cookie')!
		expect(set).toContain(`${THEME_PREVIEW_COOKIE}=${KEY}`)
		expect(set).toMatch(/HttpOnly/)
		expect(set).toMatch(/Secure/)
		expect(set).toMatch(/SameSite=lax/)
		expect(set).toMatch(/Max-Age=1800/) // never longer than the engine's key
		expect(res.headers.get('cache-control')).toBe('no-store')
	})

	it('ignores a malformed key and Exit alike: the cookie is dropped and nothing else changes', () => {
		for (const value of ['off', '', 'short', '<script>alert(1)</script>', `${KEY}; Path=/x`, 'a'.repeat(200)]) {
			const res = start(`https://a.shopnx.in/products/ring?theme_preview=${encodeURIComponent(value)}`)!
			expect(res.status).toBe(303)
			expect(res.headers.get('location')).toBe('/products/ring')
			expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^${THEME_PREVIEW_COOKIE}=; .*Max-Age=0`))
		}
	})

	it('leaves every other request alone', () => {
		expect(start('https://a.shopnx.in/?preview=x')).toBeNull()
		expect(start(`https://a.shopnx.in/?theme_preview=${KEY}`, 'POST')).toBeNull()
	})

	it('reads only a key shaped like the engine’s back from the cookie', () => {
		expect(themePreviewFrom({ get: () => KEY })).toBe(KEY)
		expect(themePreviewFrom({ get: () => undefined })).toBeNull()
		expect(themePreviewFrom({ get: () => 'not a key!' })).toBeNull()
		expect(themePreviewKey(` ${KEY} `)).toBe(KEY)
	})

	it('asks the engine with the key and takes its settings only when the engine accepted it', async () => {
		const asked: unknown[] = []
		const accepts = { layoutService: { getThemeSettings: async (a: unknown) => (asked.push(a), { preview: true, settings: { store_theme: 'garden-bazaar' } }) } }
		expect(await previewThemeSettings(accepts, KEY)).toEqual({ store_theme: 'garden-bazaar' })
		expect(asked).toEqual([{ preview: KEY }])
		// Refused (expired, unknown, editor off): the connector answers null, or the published theme without `preview`.
		expect(await previewThemeSettings({ layoutService: { getThemeSettings: async () => null } }, KEY)).toBeNull()
		expect(await previewThemeSettings({ layoutService: { getThemeSettings: async () => ({ settings: { accent: '#000' } }) } }, KEY)).toBeNull()
		expect(await previewThemeSettings({ layoutService: { getThemeSettings: async () => Promise.reject(new Error('down')) } }, KEY)).toBeNull()
		expect(await previewThemeSettings({}, KEY)).toBeNull()
	})

	it('ends the preview by deleting the cookie on the same path', () => {
		const deleted: unknown[] = []
		endThemePreview({ url: new URL('https://a.shopnx.in/'), cookies: { delete: (...a: unknown[]) => void deleted.push(a) } as never })
		expect(deleted).toEqual([[THEME_PREVIEW_COOKIE, { path: '/', httpOnly: true, secure: true, sameSite: 'lax' }]])
	})

	it('never serves a previewing visitor a kept page, nor keeps theirs for anyone else', () => {
		const req = new Request('https://a.shopnx.in/products/ring', { headers: { accept: 'text/html', cookie: `${THEME_PREVIEW_COOKIE}=${KEY}` } })
		expect(pageKey(req)).toBeNull()
	})

	it('is wired into the request, the root layout and the home page', () => {
		const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
		expect(read('../src/hooks.server.ts')).toMatch(/const themePreview = startThemePreview\(event\)\s*if \(themePreview\) return themePreview/)
		const layout = read('../src/routes/+layout.server.ts')
		expect(layout).toMatch(/themeKey \? previewThemeSettings\(services as object, themeKey\) : publishedThemeSettings/)
		expect(layout).toMatch(/'cache-control': 'private, no-store', 'x-robots-tag': 'noindex'/)
		expect(layout).toMatch(/endThemePreview\(event\)/)
		expect(read('../src/routes/(www)/+page.server.ts')).toMatch(/searchParams\.get\('preview'\) \|\| themePreviewFrom\(event\.cookies\)/)
		const bar = read('../src/lib/components/common/theme-preview-bar.svelte')
		expect(bar).toMatch(/theme_preview', 'off'/)
		expect(bar).toMatch(/prefers-reduced-motion: reduce/)
	})
})
