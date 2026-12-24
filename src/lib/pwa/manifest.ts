import { themeBackground, type ThemeSettings } from '$lib/composer/theme-tokens.js'

/**
 * The colour a phone paints its own chrome in (the address bar, the installed app's status bar and
 * splash screen): the page background, so there is no seam above the header. The theme editor's
 * published background wins, then the store palette's `--background`, then the default theme's
 * white. The other themes own their backgrounds, so they name none and the browser keeps its own.
 */
export function storeThemeColor(themeName: string | undefined, tokens: ThemeSettings | null | undefined, cssVariables: unknown): string {
	const tokenBackground = themeBackground(tokens)
	if (tokenBackground) return tokenBackground
	if ((themeName || 'default') !== 'default') return ''
	const override = Object.entries((cssVariables as Record<string, unknown>) ?? {}).find(([key]) => key === '--background')?.[1]
	const triplet =
		typeof override === 'string' && override.trim() ? override.replaceAll(',', '').replace('hsl(', '').replace(')', '').trim() : '0 0% 100%'
	return `hsl(${triplet})`
}

export type ImageSize = { width: number; height: number; type: string }

/**
 * Width, height and type read from a picture's first bytes (PNG, JPEG, WebP, GIF), or null. The
 * manifest has to state an icon's real size: the store's icon is whatever the owner uploaded (square
 * by D148, any size up to 2 MiB), and this server has no image library to measure it with.
 */
export function imageSize(bytes: Uint8Array): ImageSize | null {
	const b = bytes
	const u16be = (i: number) => (b[i] << 8) | b[i + 1]
	const u16le = (i: number) => b[i] | (b[i + 1] << 8)
	const u32be = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
	const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))
	if (b.length >= 24 && b[0] === 0x89 && ascii(1, 3) === 'PNG') return { width: u32be(16), height: u32be(20), type: 'image/png' }
	if (b.length >= 10 && ascii(0, 4) === 'GIF8') return { width: u16le(6), height: u16le(8), type: 'image/gif' }
	if (b.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
		const chunk = ascii(12, 4)
		if (chunk === 'VP8X')
			return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)), type: 'image/webp' }
		if (chunk === 'VP8 ') return { width: u16le(26) & 0x3fff, height: u16le(28) & 0x3fff, type: 'image/webp' }
		if (chunk === 'VP8L') {
			const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)
			return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, type: 'image/webp' }
		}
		return null
	}
	if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
		// Walk the JPEG segments to the first frame header (SOF0â€“SOF15, less DHT/JPG/DAC).
		let i = 2
		while (i + 9 < b.length) {
			if (b[i] !== 0xff) return null
			const marker = b[i + 1]
			if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
				return { width: u16be(i + 7), height: u16be(i + 5), type: 'image/jpeg' }
			}
			i += 2 + u16be(i + 2)
		}
	}
	return null
}

export type ManifestIcon = { src: string; sizes?: string; type?: string; purpose?: string }

/**
 * The home-screen icon entry for the store's own icon, stating only what is known about it. A
 * square raster says its measured size; an SVG says `any`; anything else (not square, not read)
 * is listed with no size, which a browser may still use but Chrome will not install from.
 */
export function storeIcon(src: string, size: ImageSize | null): ManifestIcon {
	if (/\.svg(\?|$)/i.test(src)) return { src, sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
	if (size && size.width > 0 && size.width === size.height) return { src, sizes: `${size.width}x${size.height}`, type: size.type, purpose: 'any' }
	return size ? { src, type: size.type, purpose: 'any' } : { src, purpose: 'any' }
}

// The deployment's own mark (static/favicon.png, 512 x 512), for a store that has not chosen an
// icon: the same picture its browser tab already shows.
export const FALLBACK_ICON: ManifestIcon = { src: '/favicon.png', sizes: '512x512', type: 'image/png', purpose: 'any' }

const SHORT_NAME_MAX = 12
const STOP_WORDS = new Set(['the', 'a', 'an', 'and', 'of', 'for', '&', '+'])

/**
 * The label under the home-screen icon: the whole name when it fits in about 12
 * characters, else the name without a leading "The " and trailing punctuation,
 * cut at a word boundary. A label never ends on an article or "&", and it
 * falls back to the full name rather than an empty or meaningless fragment.
 * The store's own capitalisation is kept.
 */
export function shortName(name: string): string {
	const full = name.trim()
	if (full.length <= SHORT_NAME_MAX) return full
	const core = full.replace(/^the\s+/i, '').replace(/[\s.,;:!?'"\-–—]+$/, '')
	if (core.length <= SHORT_NAME_MAX) return core || full
	const words = core.split(/\s+/)
	const kept = [words[0]]
	for (const word of words.slice(1)) {
		if ([...kept, word].join(' ').length > SHORT_NAME_MAX) break
		kept.push(word)
	}
	while (kept.length > 1 && STOP_WORDS.has(kept[kept.length - 1].toLowerCase())) kept.pop()
	const label = kept.join(' ')
	return STOP_WORDS.has(label.toLowerCase()) ? full : label
}

type ManifestInput = { name?: string | null; host: string; themeColor: string; icon: ManifestIcon }

export function buildManifest({ name, host, themeColor, icon }: ManifestInput) {
	const storeName = name?.trim() || host
	return {
		id: '/',
		name: storeName,
		short_name: shortName(storeName),
		start_url: '/?source=pwa',
		scope: '/',
		display: 'standalone',
		...(themeColor ? { theme_color: themeColor, background_color: themeColor } : {}),
		icons: [icon],
		shortcuts: [
			{ name: 'Bag', url: '/cart' },
			{ name: 'My orders', url: '/my/orders' }
		]
	}
}
