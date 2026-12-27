// Signed-in test for the browser. `connect.sid` is httpOnly and so never appears in
// document.cookie — gating on it renders signed-in visitors as guests. The sibling
// `me` cookie carries the same claims unsigned and is written and cleared alongside it.
// Anchored on a cookie boundary because a bare 'me=' also matches 'theme='.
//
// Kept import-free in its own file: the $lib/core/utils barrel re-exports the core
// package, which pulls in $app/navigation and cannot be loaded under vitest.
export const hasSessionCookie = (cookie: string) => /(^|;)\s*me=[^;]/.test(cookie)

// The same test on the server, with the `me` cookie's value as event.cookies.get returns it, decoded.
// The core UserState reads that cookie only once the page has mounted, so a server-drawn page showed
// every signed-in shopper the guest's "Login" until the script woke and swapped it for the profile.
// Signed in means what the header takes it to mean once mounted: the UserState keeps the cookie only
// when it holds a userId, and the header shows the account only when that user has a role.
export function signedInFromMeCookie(value: string | undefined): boolean {
	if (!value) return false
	try {
		const me = JSON.parse(value) as { userId?: unknown; role?: unknown } | null
		return !!me?.userId && !!me?.role
	} catch {
		return false
	}
}

// The shopper's session token lives in this server's HttpOnly `connect.sid` (server/shopper-session.ts),
// where no script on the page can read it. A connector before 0.122.0 kept it in localStorage instead,
// and a shopper signed in then would be signed out by the move; so the first load hands that token to
// POST /x/session, which checks it with the engine and sets the cookie, and it leaves localStorage.
// After that the same call, about once a day, slides the session's expiry, which the engine otherwise
// ends 30 days after sign-in. Answers 'moved' when it moved a token, 'kept' when it refreshed the
// cookie's session, 'none' otherwise. An unreachable server keeps everything for the next load.
// Only with a connector that can do without the token (GoCommerce's from 0.122.0, which exports
// SESSION_HEADER): an older one would be left signed out with its token gone. Any other connector
// has no such export, and nothing happens.
export const LEGACY_TOKEN = 'gocommerce_token'
export const SESSION_KEPT_AT = 'gc_session_kept'
const DAY = 24 * 60 * 60 * 1000

export async function keepSession(connector: object, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<'moved' | 'kept' | 'none'> {
	if (!Reflect.has(connector, 'SESSION_HEADER')) return 'none'
	let token: string | null = null
	let keptAt = 0
	try {
		token = localStorage.getItem(LEGACY_TOKEN)
		keptAt = Number(localStorage.getItem(SESSION_KEPT_AT)) || 0
	} catch {
		return 'none'
	}
	if (!token && (!hasSessionCookie(document.cookie) || now - keptAt < DAY)) return 'none'
	let res: Response
	try {
		res = await fetchFn('/x/session', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(token ? { token } : {})
		})
	} catch {
		return 'none'
	}
	if (!res.ok) return 'none'
	try {
		if (token) localStorage.removeItem(LEGACY_TOKEN)
		localStorage.setItem(SESSION_KEPT_AT, String(now))
	} catch {
		// Private mode: the token goes next time.
	}
	const { signedIn } = ((await res.json().catch(() => null)) ?? {}) as { signedIn?: boolean }
	if (!signedIn) return 'none'
	return token ? 'moved' : 'kept'
}

// A members-only shop that shows its products and keeps its prices (GoCommerce D449) answers a
// read or an add to bag with no session as it would a guest's. The connector sends the shopper's
// token along only once told the store is one, and told it only where it reads the store record,
// which this storefront does on the server alone: in the browser it never knew, so a signed-in
// shopper's Add to bag went out bare and the engine answered "Sign in to see prices and add to
// your bag". This passes on what the server's record says. The connector is passed in, and one
// without the hook (any other backend) is left alone.
export function carryMembersPrices(connector: object, store: unknown): void {
	const set = Reflect.get(connector, 'setMembersPrices')
	if (typeof set === 'function') set(membersPricesOn(store))
}

export const membersPricesOn = (store: unknown) =>
	(store as { plugins?: { pricesForMembers?: { active?: unknown } } } | null | undefined)?.plugins?.pricesForMembers?.active === true

// The layout's effect above runs only once the page is drawn, and a page's load runs before that:
// on every full load (a refresh, an opened link, the app reloading for an update) the listing's
// read went out bare and a signed-in shopper saw "Sign in to see prices" on every card. The server
// marks the page instead (+layout.svelte), and hooks.client.ts reads the mark before any load.
export function carryMembersPricesFromPage(connector: object, doc: Pick<Document, 'querySelector'>): void {
	if (doc.querySelector('meta[name="members-prices"]')) carryMembersPrices(connector, { plugins: { pricesForMembers: { active: true } } })
}
