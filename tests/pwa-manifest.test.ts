import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { buildManifest, FALLBACK_ICON, imageSize, shortName, storeIcon, storeThemeColor } from '$lib/pwa/manifest'

describe('buildManifest', () => {
	const icon = { src: 'https://cdn.example.com/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' }

	it('is built from the store: its name, icon and colour, installable standalone from /', () => {
		const m = buildManifest({ name: 'Demo Store', host: 'demo.example.com', themeColor: '#fafaf5', icon })
		expect(m).toMatchObject({
			id: '/',
			name: 'Demo Store',
			short_name: 'Demo Store',
			start_url: '/?source=pwa',
			scope: '/',
			display: 'standalone',
			theme_color: '#fafaf5',
			background_color: '#fafaf5',
			icons: [icon]
		})
		expect(m.shortcuts.map((s) => s.url)).toEqual(['/cart', '/my/orders'])
	})

	it('falls back to the host for a store with no name, and names no colour when the theme has none', () => {
		const m = buildManifest({ name: '  ', host: 'shop.example.com', themeColor: '', icon: FALLBACK_ICON })
		expect(m.name).toBe('shop.example.com')
		expect(m).not.toHaveProperty('theme_color')
		expect(m).not.toHaveProperty('background_color')
		expect(m.icons).toEqual([FALLBACK_ICON])
	})
})

describe('shortName', () => {
	it('keeps a name that fits under the icon as it is', () => {
		expect(shortName('Demo Store')).toBe('Demo Store')
		expect(shortName('THE CLEAN')).toBe('THE CLEAN')
	})
	it('drops a leading "The" and trailing punctuation instead of cutting to "THE"', () => {
		expect(shortName('THE CLEAN SKIN CO.')).toBe('CLEAN SKIN')
		expect(shortName('The Clean Skin Co.')).toBe('Clean Skin')
		expect(shortName('The Sandalwood Shop!')).toBe('Sandalwood')
	})
	it('keeps whole words up to 12 characters', () => {
		expect(shortName('Riverside Jewellers')).toBe('Riverside')
		expect(shortName('Blue Door Candle Works')).toBe('Blue Door')
	})
	it('never ends on an article, "and" or "&"', () => {
		expect(shortName('Salt & Stone Pottery Studio')).toBe('Salt & Stone')
		expect(shortName('Tea & Coffee Traders')).toBe('Tea & Coffee')
		expect(shortName('Bread and Butter Bakery Co')).toBe('Bread')
	})
	it('keeps a single long word whole', () => {
		expect(shortName('Extraordinarygoods Co')).toBe('Extraordinarygoods')
		expect(shortName('Supercalifragilistic')).toBe('Supercalifragilistic')
	})
	it('falls back to the full name when nothing meaningful is left', () => {
		expect(shortName('The')).toBe('The')
		expect(shortName('  The A & .  ')).toBe('The A & .')
	})
})

describe('storeThemeColor', () => {
	it('takes the published background, then the palette, then white, on the default theme only', () => {
		expect(storeThemeColor('default', { background: '#F0EDE6' } as any, {})).toBe('#f0ede6')
		expect(storeThemeColor('default', null, { '--background': '40 20% 97%' })).toBe('hsl(40 20% 97%)')
		expect(storeThemeColor(undefined, null, undefined)).toBe('hsl(0 0% 100%)')
		expect(storeThemeColor('wine', null, { '--background': '40 20% 97%' })).toBe('')
	})
})

describe('storeIcon', () => {
	const src = 'https://cdn.example.com/icon'
	it('states a square icon at its measured size', () => {
		expect(storeIcon(src, { width: 256, height: 256, type: 'image/jpeg' })).toEqual({ src, sizes: '256x256', type: 'image/jpeg', purpose: 'any' })
	})
	it('claims no size it does not know: not square, or not readable', () => {
		expect(storeIcon(src, { width: 600, height: 200, type: 'image/png' })).toEqual({ src, type: 'image/png', purpose: 'any' })
		expect(storeIcon(src, null)).toEqual({ src, purpose: 'any' })
	})
	it('lists an SVG at any size', () => {
		expect(storeIcon(`${src}.svg`, null)).toMatchObject({ sizes: 'any', type: 'image/svg+xml' })
	})
})

describe('imageSize', () => {
	it('reads a PNG (the deployment fallback icon is really 512 x 512)', () => {
		expect(imageSize(new Uint8Array(readFileSync('static/favicon.png')))).toEqual({ width: 512, height: 512, type: 'image/png' })
	})

	it('reads a JPEG past its leading segments', () => {
		// SOI, an APP0 segment of 16 bytes, then SOF0 with height 300, width 400.
		const jpeg = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0), 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x01, 0x90, 0x03, 0, 0, 0]
		expect(imageSize(new Uint8Array(jpeg))).toEqual({ width: 400, height: 300, type: 'image/jpeg' })
	})

	it('reads a GIF and an extended WebP', () => {
		const gif = [...'GIF89a'].map((c) => c.charCodeAt(0)).concat([0x40, 0x00, 0x20, 0x00])
		expect(imageSize(new Uint8Array(gif))).toEqual({ width: 64, height: 32, type: 'image/gif' })
		const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))
		// VP8X: canvas width and height are stored minus one, 24 bits each, at bytes 24 and 27.
		const webp = [...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...ascii('VP8X'), 10, 0, 0, 0, 0, 0, 0, 0, 0xff, 0x01, 0x00, 0xff, 0x01, 0x00]
		expect(imageSize(new Uint8Array(webp))).toEqual({ width: 512, height: 512, type: 'image/webp' })
	})

	it('gives up on anything else rather than guess', () => {
		expect(imageSize(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
		expect(imageSize(new Uint8Array([]))).toBeNull()
	})
})
