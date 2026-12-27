/**
 * Headers every storefront response carries (owner standard, standards/security.md).
 *
 * The Content-Security-Policy is SvelteKit's (kit.csp in svelte.config.js): scripts held to the
 * page's nonce, and 'strict-dynamic' for what those load. SvelteKit sends it as report-only, and it
 * is made the enforced policy here, after the page cache, for two reasons: the cache (html-cache.ts)
 * keeps no page with an enforced policy (it gives each copy of a kept page a fresh nonce in the
 * report-only one), and the theme editor's preview pages
 * (D126, D131) set their own `frame-ancestors`, naming the panel that framed them, which SvelteKit's
 * header would otherwise replace. Every page gets a `frame-ancestors`: the preview's own, or the store
 * itself and its own engine, whose panel shows the storefront in a frame. A response SvelteKit wrote
 * no policy for (an endpoint, a redirect) still gets `object-src 'none'; base-uri 'self'`.
 *
 * GOCOMMERCE_CSP_REPORT_ONLY=1 on the storefront's server leaves the policy report-only, if a store's
 * scripts turn out to need something it refuses; the reports (/x/csp-report) then say what.
 *
 * No `includeSubDomains` on HSTS: a merchant's own domain may have subdomains this storefront knows
 * nothing about. Browsers ignore the header on plain HTTP, so local development is unaffected.
 *
 * The Permissions-Policy turns off only what no page uses. Embedded videos and payment frames need
 * the rest, so it does not list them. Geolocation is the store's own pages' only, for checkout's
 * "Use my current location" (GoCommerce D410); no embedded frame may ask for it.
 */
const FIXED: Record<string, string> = {
	'strict-transport-security': 'max-age=31536000',
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'strict-origin-when-cross-origin',
	'permissions-policy': 'camera=(), microphone=(), geolocation=(self), usb=(), serial=(), hid=(), midi=(), display-capture=(), browsing-topics=()'
}

/** `'self'` plus the engine's origin when there is one. */
export function frameAncestors(engine: string | undefined): string {
	try {
		return engine ? `'self' ${new URL(engine).origin}` : "'self'"
	} catch {
		return "'self'"
	}
}

/** The response with the headers above, each only where the response has not set its own. */
// A store with nothing on sale (GoCommerce D535) keeps every page out of search, links still
// followed. A route that already says something stronger (nofollow on an order link) keeps it.
export function withNoindex(response: Response): Response {
	if (response.headers.has('x-robots-tag')) return response
	try {
		response.headers.set('x-robots-tag', 'noindex, follow')
		return response
	} catch {
		const copy = new Response(response.body, response)
		copy.headers.set('x-robots-tag', 'noindex, follow')
		return copy
	}
}

/** What every response enforces besides `frame-ancestors` when SvelteKit wrote no policy for it. */
export const ENFORCED = "object-src 'none'; base-uri 'self'"

const FRAME_ANCESTORS = /(?:^|;)\s*frame-ancestors\s[^;]*/i

/**
 * The enforced Content-Security-Policy for a response: SvelteKit's report-only policy, when there is
 * one and it is not to stay report-only, with the response's own `frame-ancestors` (a preview page's)
 * or the store's.
 */
export function enforcedPolicy(own: string | null, reported: string | null, ancestors: string, reportOnly = false): string {
	const frame = (own && FRAME_ANCESTORS.exec(own)?.[0].replace(/^;?\s*/, '')) || `frame-ancestors ${ancestors}`
	if (reported && !reportOnly) return `${reported}; ${frame}`
	return own ?? `${frame}; ${ENFORCED}`
}

const keepReportOnly = () => typeof process !== 'undefined' && process.env?.GOCOMMERCE_CSP_REPORT_ONLY === '1'

export function withSecurityHeaders(response: Response, ancestors: string, reportOnly = keepReportOnly()): Response {
	const add = (headers: Headers) => {
		for (const [name, value] of Object.entries(FIXED)) if (!headers.has(name)) headers.set(name, value)
		const reported = headers.get('content-security-policy-report-only')
		headers.set('content-security-policy', enforcedPolicy(headers.get('content-security-policy'), reported, ancestors, reportOnly))
		if (reported && !reportOnly) headers.delete('content-security-policy-report-only')
	}
	try {
		add(response.headers)
		return response
	} catch {
		// A response passed through from fetch() has immutable headers.
		const copy = new Response(response.body, response)
		add(copy.headers)
		return copy
	}
}
