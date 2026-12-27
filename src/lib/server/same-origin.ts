import { error } from '@sveltejs/kit'

// A form post or other write from another site's page is refused here, not by SvelteKit's own check
// (kit.csrf, left off in svelte.config.js). SvelteKit compares the Origin with the URL adapter-node
// builds, and behind the proxy that ends TLS, with no ORIGIN or PROTOCOL_HEADER set, that need not be
// the address the shopper used. The host is what matters, and the proxy passes it on: Traefik writes
// X-Forwarded-Host as the Host it was asked for, and keeps Host itself too.
//
// A browser always sends Origin with a cross-site POST, so a request without one is not a cross-site
// form (a server, a script on this page that sent none, a report the browser posts); "null" (a
// sandboxed frame, a redirect across sites) is refused.

const hostOf = (origin: string) => {
	try {
		return new URL(origin).host.toLowerCase()
	} catch {
		return ''
	}
}

/** The hosts this request was addressed to: the proxy's X-Forwarded-Host, and the Host it kept. */
function requestHosts(request: Request): string[] {
	const forwarded = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim().toLowerCase()
	const host = request.headers.get('host')?.trim().toLowerCase() || new URL(request.url).host.toLowerCase()
	return [forwarded, host].filter((h): h is string => !!h)
}

export function isSameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin')
	if (origin === null) return true
	const from = hostOf(origin)
	return !!from && requestHosts(request).includes(from)
}

/** Throws 403 for a write from another site. Call first thing in a POST route. */
export function refuseCrossSite(request: Request): void {
	if (!isSameOrigin(request)) error(403, 'Cross-site requests are not accepted here.')
}

/**
 * The page's form actions, each refusing a post from another site before it runs. Name the route's
 * own type, `sameOriginActions<Actions>({ ... })`, so each action keeps its event's types.
 */
export function sameOriginActions<A>(actions: A): A {
	const guarded: Record<string, (event: { request: Request }) => unknown> = {}
	for (const [name, action] of Object.entries(actions as Record<string, (event: { request: Request }) => unknown>)) {
		guarded[name] = (event) => {
			refuseCrossSite(event.request)
			return action(event)
		}
	}
	return guarded as A
}
