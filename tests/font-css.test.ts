import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetFontCss, googleFontCss } from '../src/lib/server/font-css'

const HREF = 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;700&display=swap'
const CSS = "@font-face { font-family: 'Poppins'; src: url(https://fonts.gstatic.com/p.woff2) format('woff2'); }"
const answer = (body: string, ok = true, type = 'text/css; charset=utf-8') =>
	vi.fn(async () => ({ ok, headers: new Headers({ 'content-type': type }), text: async () => body }) as Response)

describe('googleFontCss', () => {
	beforeEach(() => forgetFontCss())

	it('fetches a Google Fonts stylesheet once and keeps it', async () => {
		const f = answer(CSS)
		expect(await googleFontCss(HREF, f, 0)).toBe(CSS)
		expect(await googleFontCss(HREF, f, 1000)).toBe(CSS)
		expect(f).toHaveBeenCalledTimes(1)
	})

	it('never fetches an address that is not Google Fonts', async () => {
		const f = answer(CSS)
		expect(await googleFontCss('https://evil.example/css2?family=x', f)).toBe('')
		expect(f).not.toHaveBeenCalled()
	})

	it('leaves the page its link when Google fails, and asks again later', async () => {
		const f = vi.fn(async () => {
			throw new Error('timeout')
		})
		expect(await googleFontCss(HREF, f as unknown as typeof fetch, 0)).toBe('')
		const ok = answer(CSS)
		expect(await googleFontCss(HREF, ok, 60_000)).toBe('')
		expect(await googleFontCss(HREF, ok, 6 * 60_000)).toBe(CSS)
	})

	it('refuses an answer that could close the style tag', async () => {
		expect(await googleFontCss(HREF, answer(CSS + '</style><script>x</script>'))).toBe('')
		forgetFontCss()
		expect(await googleFontCss(HREF, answer('<html>quota</html>', false))).toBe('')
	})
})
