import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as css2 } from '../src/routes/fonts/css2/+server'
import { GET as fontFileRoute } from '../src/routes/fonts/gstatic/[...path]/+server'
import { forgetFontCss } from '../src/lib/server/font-css'
import { fontFile, forgetFontFiles } from '../src/lib/server/font-files'

const CSS = "/* latin */\n@font-face { font-family: 'Poppins'; src: url(https://fonts.gstatic.com/s/poppins/v22/a.woff2) format('woff2'); }"
const FILE = 's/poppins/v22/a.woff2'
const SOURCE = 'https://fonts.gstatic.com/' + FILE

const reply = (body: BodyInit | null, init: ResponseInit & { type?: string } = {}) =>
	new Response(body, { status: init.status ?? 200, headers: { 'content-type': init.type ?? 'text/css; charset=utf-8', ...(init.headers as object) } })
const cssEvent = (search: string, fetch: typeof globalThis.fetch) => ({ url: new URL('http://shop.test/fonts/css2' + search), fetch }) as any
const fileEvent = (path: string, fetch: typeof globalThis.fetch, search = '') =>
	({ params: { path }, url: new URL('http://store.test/fonts/gstatic/' + path + search), fetch }) as any

beforeEach(() => {
	forgetFontCss()
	forgetFontFiles()
})
afterEach(() => vi.useRealTimers())

describe('/fonts/css2', () => {
	it('serves Google’s stylesheet with the files pointed at the store, and asks Google once', async () => {
		const f = vi.fn(async () => reply(CSS))
		const res = await css2(cssEvent('?family=Poppins:wght@400&display=swap', f))
		expect(res.headers.get('content-type')).toContain('text/css')
		expect(res.headers.get('cache-control')).toBe('public, max-age=86400')
		const body = await res.text()
		expect(body).toContain('url(/fonts/gstatic/s/poppins/v22/a.woff2)')
		expect(body).not.toContain('gstatic.com')
		await css2(cssEvent('?family=Poppins:wght@400&display=swap', f))
		expect(f).toHaveBeenCalledTimes(1)
	})

	it('shares one request between visitors who arrive while Google answers', async () => {
		let answer!: (r: Response) => void
		const f = vi.fn(() => new Promise<Response>((r) => (answer = r)))
		const both = Promise.all([css2(cssEvent('?family=Inter', f)), css2(cssEvent('?family=Inter', f))])
		await Promise.resolve()
		answer(reply(CSS))
		const [a, b] = await both
		expect(await a.text()).toContain('@font-face')
		expect(await b.text()).toContain('@font-face')
		expect(f).toHaveBeenCalledTimes(1)
	})

	it('refuses what is not a font list, and says so for a while', async () => {
		const f = vi.fn()
		const res = await css2(cssEvent('?url=https://evil.example', f as any))
		expect(res.status).toBe(404)
		expect(res.headers.get('cache-control')).toBe('public, max-age=300')
		expect(f).not.toHaveBeenCalled()
	})

	it('takes only a stylesheet, of a stylesheet’s size, and gives up on Google after 1.5 s', async () => {
		const html = await css2(
			cssEvent(
				'?family=A',
				vi.fn(async () => reply('<html>@font-face</html>', { type: 'text/html' }))
			)
		)
		expect(await html.text()).toBe('')
		expect(html.headers.get('cache-control')).toBe('public, max-age=300')
		const huge = await css2(
			cssEvent(
				'?family=B',
				vi.fn(async () => reply('@font-face{}' + 'x'.repeat(300 * 1024)))
			)
		)
		expect(await huge.text()).toBe('')

		vi.useFakeTimers()
		const hang = vi.fn(
			(_: unknown, init?: RequestInit) =>
				new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))
		)
		const pending = css2(cssEvent('?family=C', hang as any))
		await vi.advanceTimersByTimeAsync(1600)
		expect(await (await pending).text()).toBe('')
	})
})

describe('/fonts/gstatic', () => {
	const font = (bytes = 10, type = 'font/woff2') => reply(new Uint8Array(bytes), { type })

	it('serves a font file for a year, kept after the first ask', async () => {
		const f = vi.fn(async () => font())
		const res = await fontFileRoute(fileEvent(FILE, f))
		expect(res.status).toBe(200)
		expect(res.headers.get('content-type')).toBe('font/woff2')
		expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
		expect((await res.arrayBuffer()).byteLength).toBe(10)
		await fontFileRoute(fileEvent(FILE, f))
		expect(f).toHaveBeenCalledTimes(1)
		expect(f).toHaveBeenCalledWith(SOURCE, expect.objectContaining({ signal: expect.any(AbortSignal) }))
	})

	it('serves a file Google names by kit, typed by its own first bytes', async () => {
		const kit = '?kit=QGYsz_wNahGAdqQ43RhPfrLv_por&skey=a19f1b3d756da88c&v=v24'
		const f = vi.fn(async () => reply(new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0]), { type: 'font/woff2' }))
		const res = await fontFileRoute(fileEvent('l/font', f, kit))
		expect(res.status).toBe(200)
		expect(res.headers.get('content-type')).toBe('font/woff2')
		expect(f).toHaveBeenCalledWith('https://fonts.gstatic.com/l/font' + kit, expect.anything())
	})

	// Google answers a kit file as text/html although its bytes are a woff2: it was refused, and a
	// theme whose heading font comes by kit (Glow) drew every page with a 502 for each of its files.
	it('serves a kit file Google labels text/html when its bytes are a font', async () => {
		const kit = '?kit=XRX_3I6Li01BKofiOc5wtlZ2di8HDLshJzgfflZC7m_le8zXTUws8nQ&skey=27bb6aa8eea8a5e7&v=v32'
		const f = vi.fn(async () => reply(new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 1, 0, 0]), { type: 'text/html; charset=utf-8' }))
		const res = await fontFileRoute(fileEvent('l/font', f, kit))
		expect(res.status).toBe(200)
		expect(res.headers.get('content-type')).toBe('font/woff2')
	})

	it('never fetches a path that is not a Google font file', async () => {
		const f = vi.fn()
		const res = await fontFileRoute(fileEvent('../../etc/passwd', f as any))
		expect(res.status).toBe(404)
		expect(res.headers.get('cache-control')).toBe('public, max-age=300')
		expect(f).not.toHaveBeenCalled()
	})

	it('remembers a miss for five minutes, then asks again', async () => {
		const f = vi.fn(async () => reply('no', { status: 404, type: 'text/plain' }))
		expect(await fontFile(SOURCE, f, 0)).toBe('missing')
		expect(await fontFile(SOURCE, f, 60_000)).toBe('missing')
		expect(f).toHaveBeenCalledTimes(1)
		expect(await fontFile(SOURCE, f, 6 * 60_000)).toBe('missing')
		expect(f).toHaveBeenCalledTimes(2)
	})

	it('passes on only a font, of a font’s size', async () => {
		expect(
			await fontFile(
				SOURCE,
				vi.fn(async () => reply('<html>', { type: 'text/html' }))
			)
		).toBe('unavailable')
		forgetFontFiles()
		expect(
			await fontFile(
				SOURCE,
				vi.fn(async () => font(600 * 1024))
			)
		).toBe('unavailable')
		forgetFontFiles()
		const res = await fontFileRoute(
			fileEvent(
				FILE,
				vi.fn(async () => reply('<html>', { type: 'text/html' }))
			)
		)
		expect(res.status).toBe(502)
		expect(res.headers.get('cache-control')).toBe('no-store')
	})

	it('shares one request between visitors, and gives up on Google after 5 s', async () => {
		let answer!: (r: Response) => void
		const f = vi.fn(() => new Promise<Response>((r) => (answer = r)))
		const both = Promise.all([fontFile(SOURCE, f), fontFile(SOURCE, f)])
		await Promise.resolve()
		answer(font())
		const [a, b] = await both
		expect(a).toBe(b)
		expect(f).toHaveBeenCalledTimes(1)

		forgetFontFiles()
		vi.useFakeTimers()
		const hang = vi.fn(
			(_: unknown, init?: RequestInit) =>
				new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))
		)
		const pending = fontFile(SOURCE, hang as any)
		await vi.advanceTimersByTimeAsync(5100)
		expect(await pending).toBe('unavailable')
	})
})
