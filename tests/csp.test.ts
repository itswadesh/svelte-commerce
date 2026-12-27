import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { cspReportLine } from '$lib/server/csp-report'
import { pageNonce } from '$lib/csp-nonce'

// svelte.config.js is read as text: importing it loads the adapter, which needs Node's own globals.
const config = readFileSync('svelte.config.js', 'utf8')
const directive = (name: string) => new RegExp(`'${name}': \\[([^\\]]*)\\]`).exec(config)?.[1] ?? ''

describe('the Content-Security-Policy', () => {
	it('holds scripts to the nonce, trusting what a nonced script loads', () => {
		expect(config).toMatch(/mode: 'auto'/)
		expect(directive('script-src')).toContain("'strict-dynamic'")
		expect(directive('object-src')).toBe("'none'")
		expect(directive('base-uri')).toBe("'self'")
		expect(directive('report-uri')).toBe("'/x/csp-report'")
	})

	it('puts the nonce on every inline script in app.html', () => {
		const html = readFileSync('src/app.html', 'utf8')
		const inline = html.match(/<script(?![^>]*\bsrc=)[^>]*>/g) ?? []
		expect(inline.length).toBeGreaterThan(0)
		for (const tag of inline) expect(tag).toContain('nonce="%sveltekit.nonce%"')
	})

	it('refuses cross-site form posts again', () => {
		expect(config).not.toMatch(/trustedOrigins/)
	})
})

describe('pageNonce', () => {
	it("reads the nonce SvelteKit put on the page's scripts", () => {
		const script = document.createElement('script')
		script.nonce = 'abc123'
		document.head.append(script)
		try {
			expect(pageNonce()).toBe('abc123')
		} finally {
			script.remove()
		}
		expect(pageNonce()).toBe('')
	})
})

describe('cspReportLine', () => {
	const report = (r: Record<string, unknown>) => JSON.stringify({ 'csp-report': r })

	it('logs the directive, the origin refused and the page, without the query', () => {
		const line = cspReportLine(
			report({
				'document-uri': 'https://shop.example/checkout?email=a@b.c',
				'effective-directive': 'script-src-elem',
				'blocked-uri': 'https://evil.example/x.js?token=1'
			}),
			1
		)
		expect(line).toBe('csp report-only: script-src-elem would block https://evil.example on /checkout')
		expect(line).not.toContain('a@b.c')
		expect(line).not.toContain('token')
	})

	it('reads the Reporting API shape too, and ignores what is not a report', () => {
		const line = cspReportLine(
			JSON.stringify([{ body: { documentURL: 'https://shop.example/', effectiveDirective: 'script-src-elem', blockedURL: 'inline' } }]),
			2
		)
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
