// A Google font file, from the store's own address (src/lib/fonts.ts). Google's file names change
// with each version, so a file never changes and the browser keeps it for a year.
import type { RequestHandler } from './$types'
import { googleFontFile } from '$lib/fonts'
import { fontFile } from '$lib/server/font-files'

const TYPES: Record<string, string> = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf' }

// A kit file (l/font?kit=…) has no extension, so its type is read from the file's own first bytes.
function typeOf(source: string, file: ArrayBuffer): string {
	const ext = /\.(woff2|woff|ttf)$/.exec(source)?.[1]
	if (ext) return TYPES[ext]
	const magic = String.fromCharCode(...new Uint8Array(file, 0, Math.min(4, file.byteLength)))
	return magic === 'wOF2' ? TYPES.woff2 : magic === 'wOFF' ? TYPES.woff : TYPES.ttf
}

// A miss is cached briefly, so a broken address is not asked of Google on every page.
const notFound = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=300' } })

export const GET: RequestHandler = async ({ params, url, fetch }) => {
	const source = googleFontFile(params.path, url.search)
	if (!source) return notFound()
	const file = await fontFile(source, fetch)
	if (file === 'missing') return notFound()
	if (file === 'unavailable') return new Response('Unavailable', { status: 502, headers: { 'cache-control': 'no-store' } })
	return new Response(file, {
		headers: {
			'content-type': typeOf(source, file),
			'cache-control': 'public, max-age=31536000, immutable',
			'access-control-allow-origin': '*'
		}
	})
}
