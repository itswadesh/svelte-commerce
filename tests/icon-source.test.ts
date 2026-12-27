import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { iconTarget, MAX_ICON_BYTES, pinnedGet, readIcon, resolvesPublic, type IconSourceOptions } from '$lib/server/icon-source'

// The manifest reads a store's icon only where the store's pictures live (icon-source.ts).
const where: IconSourceOptions = {
	origin: 'https://shop.example',
	proxyPath: '/backend',
	engine: 'https://api.engine.example',
	engineInside: 'http://engine:8090',
	cdn: 'https://img.cdn.example/'
}

const answers = (...addresses: string[]) => (async () => addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))) as never

describe('iconTarget', () => {
	it('reads an engine picture on the engine inside address', () => {
		expect(iconTarget('https://api.engine.example/media/ab.png', where)).toEqual({ url: 'http://engine:8090/media/ab.png', trusted: true })
		expect(iconTarget('http://engine:8090/media/ab.png?v=2', where)).toEqual({ url: 'http://engine:8090/media/ab.png?v=2', trusted: true })
	})

	it('reads a picture behind the proxy path straight from the engine, not through this server', () => {
		expect(iconTarget('/backend/media/ab.png', where)).toEqual({ url: 'http://engine:8090/media/ab.png', trusted: true })
		expect(iconTarget('https://shop.example/backend/media/ab.png', where)).toEqual({ url: 'http://engine:8090/media/ab.png', trusted: true })
	})

	it('reads nothing else on the storefront origin', () => {
		expect(iconTarget('/favicon.png', where)).toBeNull()
		expect(iconTarget('/backendx/media/ab.png', where)).toBeNull()
	})

	it("reads the store's picture CDN, untrusted, so it must resolve publicly", () => {
		expect(iconTarget('https://img.cdn.example/s/icon.png', where)).toEqual({ url: 'https://img.cdn.example/s/icon.png', trusted: false })
	})

	it('refuses any other host, private or not', () => {
		for (const src of [
			'https://elsewhere.example/icon.png',
			'http://169.254.169.254/latest/meta-data/',
			'http://127.0.0.1:5432/',
			'http://localhost/icon.png',
			'http://10.0.0.5/icon.png',
			'http://[::1]/icon.png',
			'http://metadata.google.internal/computeMetadata/v1/'
		]) {
			expect(iconTarget(src, where), src).toBeNull()
		}
	})

	it('refuses other schemes, credentials in the address and nonsense', () => {
		expect(iconTarget('file:///etc/passwd', where)).toBeNull()
		expect(iconTarget('https://user:pw@api.engine.example/media/a.png', where)).toBeNull()
		expect(iconTarget('http://[nonsense', where)).toBeNull()
	})

	it('refuses a CDN set to a private address', () => {
		expect(iconTarget('http://10.1.2.3/icon.png', { ...where, cdn: 'http://10.1.2.3' })).toBeNull()
	})

	it('reads nothing when this storefront has no engine', () => {
		const none = { origin: 'https://shop.example' }
		expect(iconTarget('/backend/media/a.png', none)).toBeNull()
		expect(iconTarget('https://api.engine.example/media/a.png', none)).toBeNull()
	})
})

describe('resolvesPublic', () => {
	it('accepts a name whose every address is public', async () => {
		expect(await resolvesPublic('img.cdn.example', answers('93.184.216.34', '2606:2800:220:1::1'))).toBe(true)
	})

	it('refuses a public-looking name that resolves inward', async () => {
		expect(await resolvesPublic('img.cdn.example', answers('93.184.216.34', '10.0.0.7'))).toBe(false)
		expect(await resolvesPublic('img.cdn.example', answers('169.254.169.254'))).toBe(false)
		expect(await resolvesPublic('img.cdn.example', answers('::ffff:127.0.0.1'))).toBe(false)
		expect(await resolvesPublic('img.cdn.example', answers('fd00:ec2::254'))).toBe(false)
	})

	it('refuses a name that does not resolve', async () => {
		const fails = (async () => {
			throw new Error('ENOTFOUND')
		}) as never
		expect(await resolvesPublic('nowhere.example', fails)).toBe(false)
	})
})

describe('readIcon', () => {
	const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

	it('does not follow a redirect', async () => {
		const fetcher = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } }))
		expect(await readIcon({ url: 'http://engine:8090/media/a.png', trusted: true }, fetcher as never)).toBeNull()
		expect((fetcher.mock.calls[0] as unknown[])[1]).toMatchObject({ redirect: 'manual' })
	})

	it('skips an answer that declares more than the cap', async () => {
		const fetcher = vi.fn(async () => new Response(png, { headers: { 'content-length': String(MAX_ICON_BYTES + 1) } }))
		expect(await readIcon({ url: 'http://engine:8090/media/a.png', trusted: true }, fetcher as never)).toBeNull()
	})

	it('stops reading at the cap however much is sent', async () => {
		const chunk = new Uint8Array(256 * 1024)
		let sent = 0
		const endless = new ReadableStream<Uint8Array>({
			pull(controller) {
				sent += chunk.length
				controller.enqueue(chunk)
			}
		})
		const fetcher = vi.fn(async () => new Response(endless))
		const bytes = await readIcon({ url: 'http://engine:8090/media/a.png', trusted: true }, fetcher as never)
		expect(bytes?.length).toBe(MAX_ICON_BYTES)
		expect(sent).toBeLessThan(MAX_ICON_BYTES * 2)
	})

	it('never asks a CDN that resolves inward', async () => {
		const fetcher = vi.fn(async () => new Response(png))
		const get = vi.fn(async () => new Response(png))
		expect(await readIcon({ url: 'https://img.cdn.example/a.png', trusted: false }, fetcher as never, answers('192.168.1.10'), get)).toBeNull()
		expect(fetcher).not.toHaveBeenCalled()
		expect(get).not.toHaveBeenCalled()
	})

	it('reads a CDN that resolves publicly, on the address it checked', async () => {
		const fetcher = vi.fn(async () => new Response(png))
		const get = vi.fn(async () => new Response(png))
		expect(await readIcon({ url: 'https://img.cdn.example/a.png', trusted: false }, fetcher as never, answers('93.184.216.34'), get)).toEqual(png)
		expect(fetcher).not.toHaveBeenCalled()
		expect((get.mock.calls[0] as unknown[]).slice(0, 2)).toEqual(['https://img.cdn.example/a.png', { address: '93.184.216.34', family: 4 }])
	})

	it('cannot be rebound: a second lookup answering inward is never asked', async () => {
		// The name answers public, then private, as a rebinding DNS server does between a check and
		// the connection. Only the first answer may be connected to, and the name is looked up once.
		const lookups = ['93.184.216.34', '10.0.0.7']
		const resolve = vi.fn(async () => [{ address: lookups.shift() as string, family: 4 }])
		const connectedTo: string[] = []
		const get = vi.fn(async (_url: string, to: { address: string }) => {
			connectedTo.push(to.address)
			return new Response(png)
		})
		expect(await readIcon({ url: 'https://img.cdn.example/a.png', trusted: false }, fetch, resolve as never, get)).toEqual(png)
		expect(resolve).toHaveBeenCalledTimes(1)
		expect(connectedTo).toEqual(['93.184.216.34'])
		expect(connectedTo).not.toContain('10.0.0.7')
	})
})

describe('pinnedGet', () => {
	let server: Server
	let port = 0
	const hosts: string[] = []

	beforeAll(async () => {
		server = createServer((req, res) => {
			hosts.push(req.headers.host ?? '')
			if (req.url === '/moved') {
				res.writeHead(302, { location: 'http://169.254.169.254/' })
				res.end()
				return
			}
			res.writeHead(200, { 'content-type': 'image/png' })
			res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
		})
		await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
		port = (server.address() as AddressInfo).port
	})
	afterAll(() => new Promise<void>((done) => server.close(() => done())))

	it('connects to the vetted address, whatever the name would resolve to, and keeps the Host', async () => {
		// The name has no DNS record: the connection can only succeed through the pinned lookup.
		const answer = await pinnedGet(`http://img.cdn.invalid:${port}/a.png`, { address: '127.0.0.1', family: 4 }, AbortSignal.timeout(3000))
		expect(answer.status).toBe(200)
		expect(new Uint8Array(await answer.arrayBuffer())).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))
		expect(hosts.at(-1)).toBe(`img.cdn.invalid:${port}`)
	})

	it('does not follow a redirect', async () => {
		const answer = await pinnedGet(`http://img.cdn.invalid:${port}/moved`, { address: '127.0.0.1', family: 4 }, AbortSignal.timeout(3000))
		expect(answer.ok).toBe(false)
		expect(answer.status).toBe(302)
	})
})

describe('the manifest route', () => {
	const route = readFileSync('src/routes/manifest.webmanifest/+server.ts', 'utf8')

	it('reads the icon only through icon-source', () => {
		expect(route).toContain('iconTarget(')
		expect(route).toContain('readIcon(')
		expect(route).not.toMatch(/\bfetch\(src/)
	})
})

describe('the legacy Bagisto proxies', () => {
	// They forwarded every header, the shopper's session cookie and bearer token included, and no
	// connector called them: @misiki/bagisto-connector talks to its backend's /api/v1 directly.
	it('are gone', () => {
		expect(existsSync('src/routes/bagisto-api')).toBe(false)
		expect(existsSync('src/routes/proxy/bagisto')).toBe(false)
	})
})
