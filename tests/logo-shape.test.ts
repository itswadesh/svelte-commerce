import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetLogoShapes, logoShape } from '../src/lib/server/logo-shape'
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

describe('logoShape', () => {
	beforeEach(() => forgetLogoShapes())

	it('reads the logo once and keeps its shape', async () => {
		const f = serve(png(64, 50))
		expect(await logoShape('https://engine/media/logo.png', f as unknown as typeof fetch, 0)).toBe('64 / 50')
		expect(await logoShape('https://engine/media/logo.png', f as unknown as typeof fetch, 1000)).toBe('64 / 50')
		expect(f).toHaveBeenCalledTimes(1)
	})

	it('asks for the header bytes only', async () => {
		const f = serve(png(64, 50))
		await logoShape('https://engine/media/logo.png', f as unknown as typeof fetch, 0)
		expect((f.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toMatchObject({ range: expect.stringMatching(/^bytes=0-/) })
	})

	it('gives nothing for no logo, and retries a failed read after five minutes', async () => {
		expect(await logoShape('', fetch)).toBe('')
		const down = vi.fn(async () => new Response('', { status: 500 }))
		expect(await logoShape('https://engine/media/logo.png', down as unknown as typeof fetch, 0)).toBe('')
		const up = serve(png(300, 100))
		expect(await logoShape('https://engine/media/logo.png', up as unknown as typeof fetch, 60_000)).toBe('')
		expect(await logoShape('https://engine/media/logo.png', up as unknown as typeof fetch, 6 * 60_000)).toBe('300 / 100')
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
