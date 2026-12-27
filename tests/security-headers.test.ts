import { describe, expect, it } from 'vitest'
import { frameAncestors, withSecurityHeaders } from '../src/lib/server/security-headers'

describe('withSecurityHeaders', () => {
	it('adds the headers a page has not set', () => {
		const res = withSecurityHeaders(new Response('<html>', { headers: { 'content-type': 'text/html' } }), "'self'")
		expect(res.headers.get('x-content-type-options')).toBe('nosniff')
		expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
		expect(res.headers.get('strict-transport-security')).toBe('max-age=31536000')
		expect(res.headers.get('permissions-policy')).toContain('camera=()')
		expect(res.headers.get('content-security-policy')).toBe("frame-ancestors 'self'; object-src 'none'; base-uri 'self'")
	})

	const kit = "script-src 'self' 'strict-dynamic' 'sha256-abc='; object-src 'none'"

	it("enforces SvelteKit's policy with the store's frame-ancestors", () => {
		const res = withSecurityHeaders(new Response('', { headers: { 'content-security-policy-report-only': kit } }), "'self' https://engine.example", false)
		expect(res.headers.get('content-security-policy')).toBe(`${kit}; frame-ancestors 'self' https://engine.example`)
		expect(res.headers.has('content-security-policy-report-only')).toBe(false)
	})

	it("enforces it with a preview page's own frame-ancestors", () => {
		const own = 'frame-ancestors https://admin.example.com'
		const res = withSecurityHeaders(
			new Response('', { headers: { 'content-security-policy': own, 'content-security-policy-report-only': kit } }),
			"'self'",
			false
		)
		expect(res.headers.get('content-security-policy')).toBe(`${kit}; ${own}`)
	})

	it('leaves it report-only when told to', () => {
		const res = withSecurityHeaders(new Response('', { headers: { 'content-security-policy-report-only': kit } }), "'self'", true)
		expect(res.headers.get('content-security-policy-report-only')).toBe(kit)
		expect(res.headers.get('content-security-policy')).toBe("frame-ancestors 'self'; object-src 'none'; base-uri 'self'")
	})

	it("keeps a preview page's own frame-ancestors", () => {
		const own = 'frame-ancestors https://admin.example.com'
		const res = withSecurityHeaders(new Response('', { headers: { 'content-security-policy': own } }), "'self'")
		expect(res.headers.get('content-security-policy')).toBe(own)
	})

	it('copies a response whose headers are immutable', async () => {
		const passed = Response.redirect('https://example.com/', 302)
		const res = withSecurityHeaders(passed, "'self'")
		expect(res.status).toBe(302)
		expect(res.headers.get('location')).toBe('https://example.com/')
		expect(res.headers.get('x-content-type-options')).toBe('nosniff')
	})
})

describe('frameAncestors', () => {
	it("lets the store's engine frame it", () => {
		expect(frameAncestors('https://admin.example.com/')).toBe("'self' https://admin.example.com")
		expect(frameAncestors(undefined)).toBe("'self'")
		expect(frameAncestors('not a url')).toBe("'self'")
	})
})
