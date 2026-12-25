// The store logo's own shape, read once by the server so the header can draw it at its real width.
//
// The header's <img> carried a fixed 120×40 (3:1) and `w-auto`: until the picture arrived the browser
// kept a 120 px box, and the moment it did the box took the logo's real shape. On a store whose logo
// is nearly square (All In One Store's is 51 px wide at 40 px tall) the menu beside it then jumped
// 69 px to the left on every hard reload, because the logo is fetched afresh each time (a store's
// report, 25 Dec 2026: "the homepage shakes after a refresh"). With the real shape in the server's
// page the box is right from the first paint and nothing beside it moves.
import { imageShape } from '$lib/composer/image-shape.js'

// A logo's address names its file (the engine stores uploads under their hash), so a shape read once
// stays right for as long as the store keeps that logo. A failed read is retried after five minutes.
const TTL = 24 * 60 * 60 * 1000
const FAILED_TTL = 5 * 60 * 1000
const MAX = 500

const cache = new Map<string, { at: number; ttl: number; shape: string }>()

/** "width / height" of the picture at `url`, or '' when it cannot be read in time. */
export async function logoShape(url: string | null | undefined, fetcher: typeof fetch = fetch, now = Date.now()): Promise<string> {
	if (!url) return ''
	const hit = cache.get(url)
	if (hit && now - hit.at < hit.ttl) return hit.shape
	const shape = await imageShape(url, fetcher)
	cache.delete(url)
	cache.set(url, { at: now, ttl: shape ? TTL : FAILED_TTL, shape })
	if (cache.size > MAX) cache.delete(cache.keys().next().value as string)
	return shape
}

/** Forget every kept shape: for tests. */
export function forgetLogoShapes() {
	cache.clear()
}
