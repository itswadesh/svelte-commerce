import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { cspReportLine } from '$lib/server/csp-report'

// svelte.config.js is read as text: importing it loads the adapter, which needs Node's own globals.
const config = readFileSync('svelte.config.js', 'utf8')
const directive = (name: string) => new RegExp(`'${name}': \\[([^\\]]*)\\]`).exec(config)?.[1] ?? ''

describe('the Content-Security-Policy', () => {
	it("names scripts by the page's nonce and trusts what they load", () => {
		expect(config).toMatch(/mode: 'nonce'/)
		expect(directive('script-src')).toContain("'strict-dynamic'")
		expect(directive('object-src')).toBe("'none'")
		expect(directive('base-uri')).toBe("'self'")
		expect(directive('report-uri')).toBe("'/x/csp-report'")
	})

	it("gives app.html's inline scripts the nonce", () => {
		const html = readFileSync('src/app.html', 'utf8')
		const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].map((m) => m[1])
		expect(inline.length).toBeGreaterThan(0)
		for (const attrs of inline) expect(attrs).toContain('nonce="%sveltekit.nonce%"')
	})

	it('writes no analytics script tag into the server-rendered page', () => {
		const layout = readFileSync('src/routes/+layout.svelte', 'utf8')
		expect(layout).toMatch(/let siteTagsAllowed = \$state\(false\)/)
	})
})

describe("Svelte's event replay handler", () => {
	// Svelte 5 writes onload/onerror="this.__e=event" on server-rendered pictures, and the policy
	// allows exactly that text by its hash. A Svelte upgrade that changes the text fails here, before
	// a store's pictures lose their early load and error events to the policy.
	const HANDLER = 'this.__e=event'
	const PINNED = 'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I='

	it('is the text the installed Svelte writes', () => {
		const emitter = readFileSync('node_modules/svelte/src/compiler/phases/3-transform/server/visitors/shared/element.js', 'utf8')
		expect(emitter).toContain('="' + HANDLER + '"')
	})

	it('is what a server-rendered picture with a load handler carries, and nothing else', async () => {
		const { compile } = await import('svelte/compiler')
		const { js } = compile('<img src="/a.png" alt="" onload={() => {}} onerror={() => {}} />', { generate: 'server' })
		const handlers = [...js.code.matchAll(/ on[a-z]+=\\?"([^"\\]*)/g)].map((m) => m[1])
		expect(handlers.length).toBeGreaterThan(0)
		for (const h of handlers) expect(h).toBe(HANDLER)
	})

	it('is allowed by its hash and nothing wider', () => {
		expect(`sha256-${createHash('sha256').update(HANDLER).digest('base64')}`).toBe(PINNED)
		expect(config).toContain(`export const SVELTE_EVENT_REPLAY = '${HANDLER}'`)
		expect(directive('script-src')).toContain("'unsafe-hashes', svelteEventReplayHash")
		expect(config).toMatch(/createHash\('sha256'\)\.update\(SVELTE_EVENT_REPLAY\)\.digest\('base64'\)/)
	})
})

describe('cspReportLine', () => {
	const report = (r: Record<string, unknown>) => JSON.stringify({ 'csp-report': r })

	it('logs the directive, the origin refused and the page, without the query', () => {
		const line = cspReportLine(
			report({ 'document-uri': 'https://shop.example/checkout?email=a@b.c', 'effective-directive': 'script-src-elem', 'blocked-uri': 'https://evil.example/x.js?token=1' }),
			1
		)
		expect(line).toBe('csp report-only: script-src-elem would block https://evil.example on /checkout')
		expect(line).not.toContain('a@b.c')
		expect(line).not.toContain('token')
	})

	it('reads the Reporting API shape too, and ignores what is not a report', () => {
		const line = cspReportLine(JSON.stringify([{ body: { documentURL: 'https://shop.example/', effectiveDirective: 'script-src-elem', blockedURL: 'inline' } }]), 2)
		expect(line).toBe('csp report-only: script-src-elem would block inline on /')
		expect(cspReportLine('not json', 3)).toBeNull()
	})

	it('writes at most sixty lines a minute', () => {
		const now = 10_000_000
		const lines = Array.from({ length: 70 }, () => cspReportLine(report({ 'effective-directive': 'img-src', 'blocked-uri': 'data' }), now))
		expect(lines.filter(Boolean)).toHaveLength(60)
		expect(cspReportLine(report({ 'effective-directive': 'img-src', 'blocked-uri': 'data' }), now + 61_000)).not.toBeNull()
	})
})
