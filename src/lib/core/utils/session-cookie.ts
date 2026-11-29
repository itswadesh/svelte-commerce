// Signed-in test for the browser. `connect.sid` is httpOnly and so never appears in
// document.cookie — gating on it renders signed-in visitors as guests. The sibling
// `me` cookie carries the same claims unsigned and is written and cleared alongside it.
// Anchored on a cookie boundary because a bare 'me=' also matches 'theme='.
//
// Kept import-free in its own file: the $lib/core/utils barrel re-exports the core
// package, which pulls in $app/navigation and cannot be loaded under vitest.
export const hasSessionCookie = (cookie: string) => /(^|;)\s*me=[^;]/.test(cookie)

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
