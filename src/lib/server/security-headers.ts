/**
 * Headers every storefront response carries (owner standard, standards/security.md).
 *
 * The enforced Content-Security-Policy holds only what can break no store: `frame-ancestors` (the
 * store may be framed by itself and by its own engine, whose panel shows the storefront in a frame),
 * `object-src 'none'` (no page uses a plugin) and `base-uri 'self'` (no page sets a <base>, which
 * would re-point every relative script). The theme editor's preview pages set their own (D126,
 * D131), naming the panel that framed them, and those are left as they are.
 *
 * The full policy, scripts held to SvelteKit's per-response nonce, is sent as
 * Content-Security-Policy-Report-Only (kit.csp in svelte.config.js, reports to /x/csp-report). It is
 * not enforced yet because two kinds of script are written into the server-rendered page, where no
 * nonce reaches them, and enforcing would stop them: a store's own header code from the "Header and
 * thank-you page scripts" plugin, and the Umami and Plausible tags. Scripts the page's own code adds
 * (payment SDKs, consented tags, chat widgets, Klaviyo, the thank-you code) are trusted through
 * 'strict-dynamic', and the inline ones carry the nonce as well (pageNonce in src/lib/csp-nonce.ts).
 * Once those two are added by script too, the report-only policy can become the enforced one.
 *
 * This header is added here, after the page cache (html-cache.ts), which keeps no response that
 * carries an enforced policy.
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

/** What every response enforces besides `frame-ancestors`; see the header comment. */
export const ENFORCED = "object-src 'none'; base-uri 'self'"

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

export function withSecurityHeaders(response: Response, ancestors: string): Response {
	const add = (headers: Headers) => {
		for (const [name, value] of Object.entries(FIXED)) if (!headers.has(name)) headers.set(name, value)
		if (!headers.has('content-security-policy')) headers.set('content-security-policy', `frame-ancestors ${ancestors}; ${ENFORCED}`)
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
