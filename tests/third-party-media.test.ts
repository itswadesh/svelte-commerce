import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'
import { googleFontFile, googleFontsHref, sameOriginFontCss, sameOriginFontsHref } from '$lib/fonts'
import { latinFontFiles } from '../src/lib/server/font-css'

const { default: YoutubeVideo } = await import('$lib/components/common/youtube-video.svelte')

describe('Google fonts from the store’s own address', () => {
	const HREF = 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;700&display=swap'

	it('points the page at the store, not Google', () => {
		expect(sameOriginFontsHref(HREF)).toBe('/fonts/css2?family=Poppins:wght@400;700&display=swap')
		expect(sameOriginFontsHref('/theme.css')).toBe('/theme.css')
		expect(sameOriginFontsHref(null)).toBeNull()
	})

	it('asks Google only for a font list', () => {
		expect(googleFontsHref('?family=Poppins:wght@400;700&display=swap')).toBe(HREF)
		expect(googleFontsHref('?url=https://evil.example')).toBe('')
		expect(googleFontsHref('')).toBe('')
		expect(googleFontsHref('?family=' + 'x'.repeat(2000))).toBe('')
	})

	it('serves only Google’s font files, by their own path', () => {
		expect(googleFontFile('s/poppins/v22/pxiEyp8kv8JHgFVrJJfecg.woff2')).toBe('https://fonts.gstatic.com/s/poppins/v22/pxiEyp8kv8JHgFVrJJfecg.woff2')
		expect(googleFontFile('../etc/passwd')).toBe('')
		expect(googleFontFile('s/poppins/v22/x.js')).toBe('')
		expect(googleFontFile('s/Poppins/v22/a/../b.woff2')).toBe('')
	})

	it('serves a file Google names by kit, and nothing else under l/', () => {
		const kit = '?kit=QGYsz_wNahGAdqQ43RhPfrLv_por&skey=a19f1b3d756da88c&v=v24'
		expect(googleFontFile('l/font', kit)).toBe('https://fonts.gstatic.com/l/font' + kit)
		expect(googleFontFile('l/font', '?kit=QGYsz_wNahGAdqQ43RhPfrLv_por')).toBe('https://fonts.gstatic.com/l/font?kit=QGYsz_wNahGAdqQ43RhPfrLv_por')
		expect(googleFontFile('l/font', '')).toBe('')
		expect(googleFontFile('l/font', '?kit=abcdefgh&next=https://evil.example')).toBe('')
		expect(googleFontFile('l/other', kit)).toBe('')
		expect(googleFontFile('s/poppins/v22/a.woff2', kit)).toBe('https://fonts.gstatic.com/s/poppins/v22/a.woff2')
	})

	it('rewrites a stylesheet’s files, and still preloads the Latin ones', () => {
		const css = "/* latin */\n@font-face { font-family: 'Poppins'; src: url(https://fonts.gstatic.com/s/poppins/v22/a.woff2) format('woff2'); }"
		const ours = sameOriginFontCss(css)
		expect(ours).not.toContain('gstatic.com')
		expect(ours).toContain('url(/fonts/gstatic/s/poppins/v22/a.woff2)')
		expect(latinFontFiles(ours)).toEqual(['/fonts/gstatic/s/poppins/v22/a.woff2'])
	})
})

describe('a product video from YouTube', () => {
	it('loads nothing from YouTube until the shopper presses play, then the privacy-enhanced player', async () => {
		const { container } = render(YoutubeVideo, { id: 'dQw4w9WgXcQ' })
		expect(container.querySelector('iframe')).toBeNull()
		expect(container.querySelector('img')).toBeNull()
		await fireEvent.click(screen.getByRole('button', { name: /Play video/ }))
		const frame = container.querySelector('iframe')!
		expect(frame.src).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/)
	})

	it('refuses an ID that is not one', () => {
		const { container } = render(YoutubeVideo, { id: 'x"><script>' })
		expect(container.querySelector('button')).toBeNull()
	})
})
