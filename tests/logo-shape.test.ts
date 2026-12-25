import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetLogoShapes, logoShape, readableUrl, svgSize } from '../src/lib/server/logo-shape'
import { logoWidth } from '../src/lib/components/common/logo-size'
import { latinFontFiles } from '../src/lib/server/font-css'

// A 64×50 PNG: the signature, then the IHDR chunk with the width and height.
function png(w: number, h: number) {
	const b = new Uint8Array(33)
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
	new DataView(b.buffer).setUint32(16, w)
	new DataView(b.buffer).setUint32(20, h)
	return b
}
const serve = (bytes: Uint8Array) => vi.fn(async () => new Response(bytes.buffer as ArrayBuffer, { status: 206 }))

const LOGO = 'https://engine.example/media/logo.png'
const as = (f: unknown) => f as typeof fetch

describe('logoShape', () => {
	beforeEach(() => forgetLogoShapes())

	it('reads the logo once and keeps its shape', async () => {
		const f = serve(png(64, 50))
		expect(await logoShape(LOGO, { fetcher: as(f), now: 0 })).toBe('64 / 50')
		expect(await logoShape(LOGO, { fetcher: as(f), now: 1000 })).toBe('64 / 50')
		expect(f).toHaveBeenCalledTimes(1)
	})

	it('asks for the header bytes only, and does not follow redirects', async () => {
		const f = serve(png(64, 50))
		await logoShape(LOGO, { fetcher: as(f), now: 0 })
		const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1]
		expect(init.headers).toMatchObject({ range: expect.stringMatching(/^bytes=0-/) })
		expect(init.redirect).toBe('manual')
	})

	it('gives nothing for no logo, and retries a failed read after five minutes', async () => {
		expect(await logoShape('', { fetcher: fetch })).toBe('')
		const down = vi.fn(async () => new Response('', { status: 500 }))
		expect(await logoShape(LOGO, { fetcher: as(down), now: 0 })).toBe('')
		const up = serve(png(300, 100))
		expect(await logoShape(LOGO, { fetcher: as(up), now: 60_000 })).toBe('')
		expect(await logoShape(LOGO, { fetcher: as(up), now: 6 * 60_000 })).toBe('300 / 100')
	})

	it('treats a redirect as no shape, for a day', async () => {
		const moved = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } }))
		expect(await logoShape(LOGO, { fetcher: as(moved), now: 0 })).toBe('')
		const up = serve(png(64, 50))
		expect(await logoShape(LOGO, { fetcher: as(up), now: 60 * 60_000 })).toBe('')
		expect(up).not.toHaveBeenCalled()
	})

	it('shares one request between visitors who arrive while it is out', async () => {
		let release: () => void = () => {}
		const gate = new Promise<void>((r) => (release = r))
		const f = vi.fn(async () => {
			await gate
			return new Response(png(64, 50).buffer as ArrayBuffer, { status: 206 })
		})
		const waiting = [1, 2, 3].map(() => logoShape(LOGO, { fetcher: as(f), now: 0 }))
		release()
		expect(await Promise.all(waiting)).toEqual(['64 / 50', '64 / 50', '64 / 50'])
		expect(f).toHaveBeenCalledTimes(1)
	})

	it('reads an SVG logo from its viewBox, else its width and height', async () => {
		const svg = (root: string) =>
			vi.fn(async () => new Response(`<?xml version="1.0"?>\n<!-- logo -->\n${root}<path d="M0 0"/></svg>`, { status: 200 }))
		expect(
			await logoShape('https://engine.example/a.svg', { fetcher: as(svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40">')), now: 0 })
		).toBe('12000 / 4000')
		expect(await logoShape('https://engine.example/b.svg', { fetcher: as(svg('<svg width="90px" height="30">')), now: 0 })).toBe('9000 / 3000')
		expect(svgSize(new TextEncoder().encode('<svg width="100%" height="2em">'))).toBeNull()
	})

	it('keeps an SVG with no size for a day instead of asking every five minutes', async () => {
		const f = vi.fn(async () => new Response('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>', { status: 200 }))
		expect(await logoShape('https://engine.example/c.svg', { fetcher: as(f), now: 0 })).toBe('')
		expect(await logoShape('https://engine.example/c.svg', { fetcher: as(f), now: 60 * 60_000 })).toBe('')
		expect(f).toHaveBeenCalledTimes(1)
	})

	it('reads a relative logo against the page, through the store itself', async () => {
		const f = serve(png(64, 50))
		const shape = await logoShape('/backend/media/logo.png', { fetcher: as(f), now: 0, base: 'https://shop.example', trustedHosts: ['shop.example'] })
		expect(shape).toBe('64 / 50')
		expect((f.mock.calls[0] as unknown as [string])[0]).toBe('https://shop.example/backend/media/logo.png')
	})
})

describe('readableUrl', () => {
	const trusted = ['shop.example', 'http://127.0.0.1:8094/']

	it('reads only http and https', () => {
		for (const url of ['file:///etc/passwd', 'ftp://engine.example/a.png', 'data:image/png;base64,AAAA', 'javascript:alert(1)', 'gopher://x/'])
			expect(readableUrl(url, undefined, trusted), url).toBe('')
		expect(readableUrl('https://user:pw@cdn.example/a.png', undefined, trusted)).toBe('')
		expect(readableUrl('https://cdn.example/a.png', undefined, trusted)).toBe('https://cdn.example/a.png')
	})

	it('refuses loopback, link-local, private and localhost hosts', () => {
		for (const url of [
			'http://localhost/a.png',
			'http://shop.localhost/a.png',
			'http://127.0.0.1/a.png',
			'http://127.1.2.3:9000/a.png',
			'http://0.0.0.0/a.png',
			'http://10.0.0.5/a.png',
			'http://172.16.0.1/a.png',
			'http://172.31.255.255/a.png',
			'http://192.168.1.1/a.png',
			'http://169.254.169.254/latest/meta-data',
			'http://100.64.0.1/a.png',
			'http://[::1]/a.png',
			'http://[fd00::1]/a.png',
			'http://[fe80::1]/a.png',
			'http://[::ffff:127.0.0.1]/a.png'
		])
			expect(readableUrl(url, undefined, trusted), url).toBe('')
		expect(readableUrl('http://172.32.0.1/a.png', undefined, trusted)).toBe('http://172.32.0.1/a.png')
	})

	it('reads a private address when it is the engine the store runs on', () => {
		expect(readableUrl('http://127.0.0.1:8094/media/a.png', undefined, trusted)).toBe('http://127.0.0.1:8094/media/a.png')
		// The same machine on another port is not the engine.
		expect(readableUrl('http://127.0.0.1:5432/', undefined, trusted)).toBe('')
	})
})

describe('logoWidth', () => {
	it('draws the logo at its own width for the height it is shown at', () => {
		// All In One Store's logo: nearly square, so 51 px at 40 px tall, not the 120 px box it held.
		expect(logoWidth('300 / 235', 40, 120)).toBe(51)
		expect(logoWidth('400 / 100', 36, 144)).toBe(144)
	})

	it('keeps the old box when the shape is unknown, and caps a very wide logo', () => {
		expect(logoWidth('', 40, 120)).toBe(120)
		expect(logoWidth(undefined, 40, 120)).toBe(120)
		expect(logoWidth('0 / 0', 40, 120)).toBe(120)
		expect(logoWidth('nonsense', 40, 120)).toBe(120)
		expect(logoWidth('1000 / 50', 36, 144, 200)).toBe(200)
	})
})

describe('latinFontFiles', () => {
	const face = (subset: string, url: string) =>
		`/* ${subset} */\n@font-face {\n  font-family: 'Montserrat';\n  font-weight: 400;\n  src: url(${url}) format('woff2');\n  unicode-range: U+0000-00FF;\n}\n`

	it('names the Latin file once, however many weights share it', () => {
		const css =
			face('cyrillic', 'https://fonts.gstatic.com/s/m/c.woff2') +
			face('latin-ext', 'https://fonts.gstatic.com/s/m/le.woff2') +
			face('latin', 'https://fonts.gstatic.com/s/m/l.woff2') +
			face('latin', 'https://fonts.gstatic.com/s/m/l.woff2')
		expect(latinFontFiles(css)).toEqual(['https://fonts.gstatic.com/s/m/l.woff2'])
	})

	it('keeps at most two files and only Google font files', () => {
		const css =
			face('latin', 'https://fonts.gstatic.com/s/a/l.woff2') +
			face('latin', 'https://evil.example/x.woff2') +
			face('latin', 'https://fonts.gstatic.com/s/b/l.woff2') +
			face('latin', 'https://fonts.gstatic.com/s/c/l.woff2')
		expect(latinFontFiles(css)).toEqual(['https://fonts.gstatic.com/s/a/l.woff2', 'https://fonts.gstatic.com/s/b/l.woff2'])
		expect(latinFontFiles('')).toEqual([])
	})
})
