// Where the manifest may read a store's icon from, and the read itself, capped.
//
// The icon's address is store data: the engine's icon media, which may be a picture the merchant
// uploaded or any http(s) address they linked. The manifest reads it to state its size, so an
// unchecked address let a merchant make this server send GETs to whatever sits beside it on the
// network (the cloud's metadata service, a database's HTTP port). So only the places a store's
// pictures really live are read: the engine's own media, reached on its inside address, and the
// store's picture CDN when that resolves to a public address. Any other icon is still listed, with
// no size, as one that could not be read always was.
import { lookup } from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import { isIP } from 'node:net'
import { Readable } from 'node:stream'
import { privateHost } from '$lib/server/logo-shape'

export type IconSourceOptions = {
	/** The storefront's own origin, which a relative icon (the engine behind the proxy path) resolves against. */
	origin: string
	/** The mount the browser reaches the engine at on this origin (PUBLIC_GOCOMMERCE_PROXY_PATH). */
	proxyPath?: string
	/** The engine's public address (PUBLIC_GOCOMMERCE_API_URL). */
	engine?: string
	/** The engine's address from inside (GOCOMMERCE_INTERNAL_URL, else the public one). */
	engineInside?: string
	/** The store's picture CDN (the image-cdn plugin's URL). */
	cdn?: string | null
}

export type IconTarget = { url: string; trusted: boolean }

const originOf = (value: string | null | undefined): string => {
	if (!value) return ''
	try {
		return new URL(value).origin
	} catch {
		return ''
	}
}

/**
 * The address to read the icon at, or null for one the server must not ask for. `trusted` marks the
 * engine's own address, which the operator configured and which is often private by design (a
 * container name); a CDN address still has to resolve publicly, see `resolvesPublic`.
 */
export function iconTarget(src: string, options: IconSourceOptions): IconTarget | null {
	let parsed: URL
	try {
		parsed = new URL(src, options.origin)
	} catch {
		return null
	}
	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
	if (parsed.username || parsed.password) return null
	const inside = originOf(options.engineInside) || originOf(options.engine)
	const path = `${parsed.pathname}${parsed.search}`

	// The engine behind this storefront's proxy path: read straight from the engine, never through
	// this server's own front door with the shopper's cookies.
	const mount = options.proxyPath?.replace(/\/+$/, '')
	if (parsed.origin === originOf(options.origin)) {
		if (!inside || !mount || !parsed.pathname.startsWith(`${mount}/`)) return null
		return { url: `${inside}${path.slice(mount.length)}`, trusted: true }
	}
	if (inside && (parsed.origin === originOf(options.engine) || parsed.origin === originOf(options.engineInside))) {
		return { url: `${inside}${path}`, trusted: true }
	}
	const cdn = originOf(options.cdn)
	if (cdn && parsed.origin === cdn && !privateHost(parsed.hostname)) return { url: parsed.href, trusted: false }
	return null
}

export type Vetted = { address: string; family: 4 | 6 }

/**
 * The one address the server will connect to for `hostname`, or null when any address it resolves
 * to is loopback, private, link-local or a metadata one. The name is looked up once, here: the
 * connection is then pinned to this address (see pinnedGet), so a second lookup cannot answer with
 * an inward address after this one answered with a public one.
 */
export async function vetHost(hostname: string, resolve: typeof lookup = lookup): Promise<Vetted | null> {
	const host = hostname.replace(/^\[|\]$/g, '')
	if (privateHost(host)) return null
	const literal = isIP(host)
	if (literal) return { address: host, family: literal as 4 | 6 }
	try {
		const answers = await resolve(host, { all: true })
		if (!answers.length || answers.some((a) => privateHost(a.address))) return null
		return { address: answers[0].address, family: answers[0].family === 6 ? 6 : 4 }
	} catch {
		return null
	}
}

/** Whether every address `hostname` resolves to is public. */
export async function resolvesPublic(hostname: string, resolve: typeof lookup = lookup): Promise<boolean> {
	return (await vetHost(hostname, resolve)) !== null
}

export type PinnedGet = (url: string, to: Vetted, signal: AbortSignal) => Promise<Response>

/**
 * A GET of `url` that connects to `to` and nowhere else: the socket's lookup answers with the
 * vetted address whatever name it is asked for, while the Host header and the TLS server name stay
 * the URL's, so the CDN's certificate is still checked against its own name. Node's http client
 * follows no redirect.
 */
export const pinnedGet: PinnedGet = (url, to, signal) =>
	new Promise((resolvePromise, reject) => {
		const target = new URL(url)
		const client = target.protocol === 'https:' ? https : http
		const req = client.request(
			target,
			{
				method: 'GET',
				signal,
				lookup: ((_name: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) =>
					options?.all ? callback(null, [{ address: to.address, family: to.family }]) : callback(null, to.address, to.family)) as never
			},
			(res) => {
				const status = res.statusCode ?? 0
				const headers = new Headers()
				for (const [name, value] of Object.entries(res.headers)) if (typeof value === 'string') headers.set(name, value)
				if (status < 200 || status > 299 || status === 204 || status === 205) {
					res.destroy()
					resolvePromise(new Response(null, { status: status >= 200 && status <= 599 && status !== 204 && status !== 205 ? status : 502, headers }))
					return
				}
				resolvePromise(new Response(Readable.toWeb(res) as ReadableStream<Uint8Array>, { status, headers }))
			}
		)
		req.on('error', reject)
		req.end()
	})

// An icon is a few kilobytes; the largest a store should use is a 1024 px PNG. Past this the read
// stops, so a huge or endless answer costs this server nothing.
export const MAX_ICON_BYTES = 1024 * 1024
const TIMEOUT_MS = 3000

/**
 * The first MAX_ICON_BYTES of the icon, or null when it cannot be read: a redirect is not followed
 * (it could lead anywhere), a declared length over the cap is not read, and the whole read gives up
 * after three seconds.
 */
export async function readIcon(
	target: IconTarget,
	fetcher: typeof fetch = fetch,
	resolve: typeof lookup = lookup,
	get: PinnedGet = pinnedGet
): Promise<Uint8Array | null> {
	// The engine's own address is the operator's word. Anything else is looked up once and the
	// connection pinned to the address that passed.
	const vetted = target.trusted ? null : await vetHost(new URL(target.url).hostname, resolve)
	if (!target.trusted && !vetted) return null
	try {
		const signal = AbortSignal.timeout(TIMEOUT_MS)
		const response = vetted ? await get(target.url, vetted, signal) : await fetcher(target.url, { redirect: 'manual', signal })
		if (!response.ok || !response.body) return null
		if (Number(response.headers.get('content-length') ?? 0) > MAX_ICON_BYTES) {
			await response.body.cancel().catch(() => {})
			return null
		}
		const reader = response.body.getReader()
		const chunks: Uint8Array[] = []
		let length = 0
		while (length < MAX_ICON_BYTES) {
			const { done, value } = await reader.read()
			if (done) break
			chunks.push(value)
			length += value.length
		}
		await reader.cancel().catch(() => {})
		const bytes = new Uint8Array(Math.min(length, MAX_ICON_BYTES))
		let at = 0
		for (const chunk of chunks) {
			const part = chunk.subarray(0, bytes.length - at)
			bytes.set(part, at)
			at += part.length
			if (at >= bytes.length) break
		}
		return bytes
	} catch {
		return null
	}
}
