// The Google font files the store serves from its own address (routes/fonts/gstatic): fetched by
// the server, kept in memory, one request to Google however many visitors ask at once.
import { timeoutSignal } from './font-css'

// A Latin subset is 15-50 KB; a whole family's file stays well under this.
const MAX_BYTES = 512 * 1024
const MAX_FILES = 60
const TIMEOUT_MS = 5000
// How long Google's "no such file" or a failed read is remembered before asking again.
const MISS_TTL = 5 * 60 * 1000

export type FontFileResult = ArrayBuffer | 'missing' | 'unavailable'

const kept = new Map<string, ArrayBuffer>()
const misses = new Map<string, { at: number; result: 'missing' | 'unavailable' }>()
const inflight = new Map<string, Promise<FontFileResult>>()

async function read(source: string, fetcher: typeof fetch): Promise<FontFileResult> {
	try {
		const res = await fetcher(source, { signal: timeoutSignal(TIMEOUT_MS) })
		if (res.status === 404) return 'missing'
		const type = res.headers.get('content-type') ?? ''
		const size = Number(res.headers.get('content-length') ?? 0)
		// Only a font, and only one of a font's size, is passed on.
		if (!res.ok || !/^(font\/|application\/(font|x-font|octet-stream))/.test(type) || size > MAX_BYTES) return 'unavailable'
		const body = await res.arrayBuffer()
		return body.byteLength <= MAX_BYTES ? body : 'unavailable'
	} catch {
		return 'unavailable'
	}
}

/** A font file's bytes, or why there are none. `source` is a checked fonts.gstatic.com address. */
export async function fontFile(source: string, fetcher: typeof fetch, now = Date.now()): Promise<FontFileResult> {
	const hit = kept.get(source)
	if (hit) return hit
	const miss = misses.get(source)
	if (miss && now - miss.at < MISS_TTL) return miss.result
	const pending = inflight.get(source)
	if (pending) return pending
	const reading = read(source, fetcher).then((result) => {
		if (typeof result === 'string') {
			misses.set(source, { at: now, result })
			if (misses.size > MAX_FILES) misses.delete(misses.keys().next().value as string)
		} else {
			misses.delete(source)
			kept.set(source, result)
			if (kept.size > MAX_FILES) kept.delete(kept.keys().next().value as string)
		}
		return result
	})
	inflight.set(source, reading)
	try {
		return await reading
	} finally {
		inflight.delete(source)
	}
}

/** Forget every kept file and miss: for tests. */
export function forgetFontFiles(): void {
	kept.clear()
	misses.clear()
	inflight.clear()
}
