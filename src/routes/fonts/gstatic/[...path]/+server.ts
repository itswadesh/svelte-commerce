// A Google font file, from the store's own address (src/lib/fonts.ts). Google's file names change
// with each version, so a file never changes and the browser keeps it for a year.
import type { RequestHandler } from './$types'
import { googleFontFile } from '$lib/fonts'

const TYPES: Record<string, string> = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf' }
const MAX_FILES = 60
const MAX_BYTES = 512 * 1024

// The files most asked for, kept in memory: a store's two or three faces are asked for by every
// first visitor, and each would otherwise be a round trip to Google.
const kept = new Map<string, ArrayBuffer>()

export const GET: RequestHandler = async ({ params, fetch }) => {
	const source = googleFontFile(params.path)
	if (!source) return new Response('Not found', { status: 404 })
	const type = TYPES[source.slice(source.lastIndexOf('.') + 1)]
	let body = kept.get(source)
	if (!body) {
		try {
			const res = await fetch(source, { signal: AbortSignal.timeout(5000) })
			if (!res.ok) return new Response('Not found', { status: 404 })
			body = await res.arrayBuffer()
		} catch {
			return new Response('Unavailable', { status: 502, headers: { 'cache-control': 'no-store' } })
		}
		if (body.byteLength <= MAX_BYTES) {
			kept.set(source, body)
			if (kept.size > MAX_FILES) kept.delete(kept.keys().next().value as string)
		}
	}
	return new Response(body, {
		headers: {
			'content-type': type,
			'cache-control': 'public, max-age=31536000, immutable',
			'access-control-allow-origin': '*'
		}
	})
}
