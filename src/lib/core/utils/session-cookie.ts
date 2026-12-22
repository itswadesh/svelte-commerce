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

// The GoCommerce connector keeps the shopper's bearer token in localStorage and writes only a fixed
// marker into `connect.sid`, so the server, which checks a store's sign-in wall with the engine
// (liveSession), would have nothing to check. This puts the token in the cookie in place of the
// marker. Only while a `connect.sid` is there: one the server cleared as dead stays cleared, and
// signing out (which clears both) is left alone. Answers whether it changed the cookie.
// The key is the connector's own; another connector has no such entry and nothing happens.
export function carrySessionToken(): boolean {
	let token: string | null = null
	try {
		token = localStorage.getItem('gocommerce_token')
	} catch {
		return false
	}
	const sid = /(?:^|;\s*)connect\.sid=([^;]*)/.exec(document.cookie)?.[1]
	if (!token || sid === undefined || sid === encodeURIComponent(token)) return false
	const secure = location.protocol === 'https:' ? '; secure' : ''
	document.cookie = `connect.sid=${encodeURIComponent(token)}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${secure}`
	return true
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
