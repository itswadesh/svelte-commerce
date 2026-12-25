// The store logo's own shape, read once by the server so the header can draw it at its real width.
//
// The header's <img> carried a fixed 120×40 (3:1) and `w-auto`: until the picture arrived the browser
// kept a 120 px box, and the moment it did the box took the logo's real shape. On a store whose logo
// is nearly square (All In One Store's is 51 px wide at 40 px tall) the menu beside it then jumped
// 69 px to the left on every hard reload, because the logo is fetched afresh each time (a store's
// report, 25 Dec 2026: "the homepage shakes after a refresh"). With the real shape in the server's
// page the box is right from the first paint and nothing beside it moves.
import { headerSize } from '$lib/composer/image-shape.js'

// A logo's address names its file (the engine stores uploads under their hash), so a shape read once
// stays right for as long as the store keeps that logo, and so does a file that has no shape to read
// (an SVG without a size, say). Only a failed request is tried again, after five minutes.
const TTL = 24 * 60 * 60 * 1000
const FAILED_TTL = 5 * 60 * 1000
const MAX = 500
// Enough for a JPEG whose EXIF block comes before the frame header, and for any SVG's root element.
const HEADER_BYTES = 65536

const cache = new Map<string, { at: number; ttl: number; shape: string }>()
// One request per address however many visitors arrive while it is out: each would otherwise wait
// up to 1.5 s on its own copy.
const inFlight = new Map<string, Promise<{ shape: string; ttl: number }>>()

export type LogoShapeOptions = {
	fetcher?: typeof fetch
	now?: number
	/** The page's own address, which a relative logo (the engine behind the store's proxy) resolves against. */
	base?: string
	/** Hosts the logo normally lives on (the store's own, the engine's, its picture CDN): read even when private. */
	trustedHosts?: (string | null | undefined)[]
}

/** "width / height" of the picture at `url`, or '' when it has none or cannot be read in time. */
export async function logoShape(url: string | null | undefined, options: LogoShapeOptions = {}): Promise<string> {
	const { fetcher = fetch, now = Date.now(), base, trustedHosts = [] } = options
	const target = readableUrl(url, base, trustedHosts)
	if (!target) return ''
	const hit = cache.get(target)
	if (hit && now - hit.at < hit.ttl) return hit.shape
	let pending = inFlight.get(target)
	if (!pending) {
		pending = readShape(target, fetcher).finally(() => inFlight.delete(target))
		inFlight.set(target, pending)
	}
	const { shape, ttl } = await pending
	cache.delete(target)
	cache.set(target, { at: now, ttl, shape })
	if (cache.size > MAX) cache.delete(cache.keys().next().value as string)
	return shape
}

/**
 * The address to read, or '' for one the server must not ask for. The URL comes from store data, so
 * the server fetching it must not become a way to reach what sits beside it: only http(s), and no
 * loopback, link-local or private address unless it is one of the hosts the logo normally lives on.
 * (A public name that resolves to a private address is not caught here; redirects are refused below,
 * so at least a public host cannot bounce the request inwards.)
 */
export function readableUrl(url: string | null | undefined, base: string | undefined, trustedHosts: (string | null | undefined)[]): string {
	if (!url) return ''
	let parsed: URL
	try {
		parsed = new URL(url, base)
	} catch {
		return ''
	}
	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
	if (parsed.username || parsed.password) return ''
	const trusted = trustedHosts.filter(Boolean).map((h) => hostOf(h as string))
	if (trusted.includes(parsed.host.toLowerCase())) return parsed.href
	return privateHost(parsed.hostname) ? '' : parsed.href
}

function hostOf(value: string): string {
	try {
		return new URL(value.includes('://') ? value : `http://${value}`).host.toLowerCase()
	} catch {
		return value.toLowerCase()
	}
}

/** Loopback, link-local, private and unspecified addresses, and `localhost` names. */
export function privateHost(hostname: string): boolean {
	const h = hostname.toLowerCase().replace(/^\[|\]$/g, '')
	if (h === 'localhost' || h.endsWith('.localhost') || h === '') return true
	const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h)
	if (v4) {
		const [a, b] = [Number(v4[1]), Number(v4[2])]
		return (
			a === 0 ||
			a === 10 ||
			a === 127 ||
			(a === 169 && b === 254) ||
			(a === 172 && b >= 16 && b <= 31) ||
			(a === 192 && b === 168) ||
			(a === 100 && b >= 64 && b <= 127)
		)
	}
	if (h.includes(':')) {
		// IPv6: loopback, unspecified, unique-local (fc00::/7), link-local (fe80::/10), and IPv4-mapped.
		if (h === '::1' || h === '::') return true
		if (/^f[cd]/.test(h) || /^fe[89ab]/.test(h)) return true
		const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(h)
		if (mapped) return privateHost(mapped[1])
		if (/^::ffff:/.test(h)) return true
	}
	return false
}

async function readShape(url: string, fetcher: typeof fetch): Promise<{ shape: string; ttl: number }> {
	try {
		// Only the header is wanted. A redirect is not followed: it could lead anywhere.
		const res = await fetcher(url, { headers: { range: `bytes=0-${HEADER_BYTES - 1}` }, redirect: 'manual', signal: AbortSignal.timeout(1500) })
		if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) return { shape: '', ttl: TTL }
		if (!res.ok) return { shape: '', ttl: FAILED_TTL }
		const reader = res.body?.getReader()
		if (!reader) return { shape: '', ttl: FAILED_TTL }
		let bytes = new Uint8Array(0)
		try {
			while (bytes.length < HEADER_BYTES) {
				const { done, value } = await reader.read()
				if (done) break
				const next = new Uint8Array(bytes.length + value.length)
				next.set(bytes)
				next.set(value, bytes.length)
				bytes = next
				const size = headerSize(bytes) ?? svgSize(bytes)
				if (size) return { shape: `${size[0]} / ${size[1]}`, ttl: TTL }
			}
		} finally {
			reader.cancel().catch(() => {})
		}
		// The whole header arrived and names no size (an SVG without one, or another kind of file):
		// asking again will not change that.
		return { shape: '', ttl: TTL }
	} catch {
		return { shape: '', ttl: FAILED_TTL }
	}
}

/** An SVG's size from its root element: the viewBox, else plain width and height. Null otherwise. */
export function svgSize(bytes: Uint8Array): [number, number] | null {
	const text = new TextDecoder().decode(bytes)
	const root = /<svg\b[^>]*>/i.exec(text)?.[0]
	if (!root) return null
	const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(root)?.[1]
	const box = attr('viewBox')
		?.trim()
		.split(/[\s,]+/)
		.map(Number)
	if (box?.length === 4 && box[2] > 0 && box[3] > 0) return [round(box[2]), round(box[3])]
	const length = (v: string | undefined) => (v && /^\s*\d+(\.\d+)?\s*(px)?\s*$/i.test(v) ? Number.parseFloat(v) : 0)
	const w = length(attr('width'))
	const h = length(attr('height'))
	return w > 0 && h > 0 ? [round(w), round(h)] : null
}

// A shape is "w / h" in whole numbers (safeShape); keep two decimals' worth of an SVG's ratio.
const round = (n: number) => Math.max(1, Math.round(n * 100))

/** Forget every kept shape: for tests. */
export function forgetLogoShapes() {
	cache.clear()
	inFlight.clear()
}
