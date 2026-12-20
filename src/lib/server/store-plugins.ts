import { services } from 'kitcommerce.config'

type Flag = { active?: unknown } | undefined
export type StoreSwitches = { isGuestCheckout?: Flag; signInToShop?: Flag; pricesForMembers?: Flag }

// The store's own switches, from the record the connector already keeps for every request (the
// closed-store gate reads the same one). Read structurally, as store-lock.ts does: a connector
// that predates a switch leaves it out, and a missing switch means today's behaviour.
export async function storeSwitches(): Promise<StoreSwitches> {
	const stores = Reflect.get(services, 'storeService') as
		{ getStoreByIdOrDomain?: () => Promise<{ plugins?: StoreSwitches } | null | undefined> } | undefined
	try {
		return (await stores?.getStoreByIdOrDomain?.())?.plugins ?? {}
	} catch {
		return {}
	}
}

// Whether a signed-in shopper's engine reads carry their session (GoCommerce D449), for handleFetch.
// handleFetch also sees the store-record reads themselves, and the connector shares one in-flight
// read per store: waiting on storeSwitches() from inside that read waited on itself, and every page
// of the store hung behind it (Suyaki, 11 Dec). So the record `handle` put in locals answers first;
// otherwise only a read already finished does (the connector keeps it a minute), and one still in
// flight, which may be this very read, answers no without waiting. Worst case a members-only store
// serves one cold-cache read without the session: it shows "Sign in to see prices", never a hang.
export async function membersSeePrices(
	locals: { storeDetails?: object | null },
	read: () => Promise<StoreSwitches> = storeSwitches
): Promise<boolean> {
	if (locals.storeDetails) return (locals.storeDetails as { plugins?: StoreSwitches }).plugins?.pricesForMembers?.active === true
	let timer: ReturnType<typeof setTimeout> | undefined
	// A finished read settles in microtasks, before a zero timer fires; one in flight does not.
	const late = new Promise<StoreSwitches>((done) => (timer = setTimeout(() => done({}), 0)))
	try {
		return (await Promise.race([read(), late])).pricesForMembers?.active === true
	} finally {
		clearTimeout(timer)
	}
}

// Whether the store runs the shop assistant. Its engine module registers the `shop-assistant` plugin,
// so an engine without the module (hosted stores) or a store with it off has no such key, and asking
// the module's status route there only put a 404 in every shopper's console. The connector keeps
// this list a minute, and the store record already read it for this request.
export async function shopAssistantOn(): Promise<boolean> {
	// A connector with no assistant service (Litekart's) is not asked for its plugin list at all.
	if (!Reflect.get(services, 'shopAssistantService')) return false
	return pluginOn('shop-assistant')
}

// Whether the engine lists a plugin as switched on. For a storefront-only switch the connector does
// not map into the store record (the slide-out bag, GoCommerce D382): the engine's public plugin list
// names every enabled plugin, so a key missing from it, or no list at all, reads as off.
export async function pluginOn(key: string): Promise<boolean> {
	const plugins = Reflect.get(services, 'pluginsService') as
		{ list?: () => Promise<{ data?: Array<{ key?: string }> } | null | undefined> } | undefined
	try {
		return !!(await plugins?.list?.())?.data?.some((p) => p?.key === key)
	} catch {
		return false
	}
}

type Cookies = { get(name: string): string | undefined; delete(name: string, opts: { path: string }): void }

// The storefront's own sign-in marker: the connector sets `connect.sid` beside the session it keeps
// in the browser. Its presence proves nothing (anyone can send `connect.sid=x`), so it only steers
// what is shown; anything a signed-out visitor may not see asks `liveSession` instead.
export const hasSession = (cookies: Pick<Cookies, 'get'>) => !!cookies.get('connect.sid')

// What the GoCommerce connector writes into `connect.sid` at sign-in. The browser swaps it for the
// session token before the next navigation (carrySessionToken), so the engine is never asked about it.
const MARKER = 'gocommerce'
const CHECK_MS = 2500

// Whether `connect.sid` holds a session the engine accepts for this store: the cookie carries the
// shopper's bearer token, and the engine's `GET /x/identity/me` answers for it under the store's
// X-Store, which the connector sets from the request's host. Fails closed: no token, no connector to
// ask, an error or no answer within 2.5 s all read as signed out. Only the engine's own 401 clears
// the cookies; a slow or failing engine leaves a real shopper's cookies for the next page.
//
// The 401 clears `me` with `connect.sid`. `me` is what the header reads to show the account menu and
// Sign out, and the connector renews it for a year, so clearing the session alone left a shopper whose
// session the engine had ended (a password reset, a block, expiry) shown as signed in, with no prices
// on any page and nothing asking them to sign in again (All In One Store, 20 Dec).
export async function liveSession(cookies: Cookies): Promise<boolean> {
	const token = cookies.get('connect.sid')
	if (!token || token === MARKER) return false
	const users = Reflect.get(services, 'userService') as
		{ engine?: (path: string, req: { headers: Record<string, string> }) => Promise<unknown> } | undefined
	if (typeof users?.engine !== 'function') return false
	let timer: ReturnType<typeof setTimeout> | undefined
	try {
		await Promise.race([
			users.engine('/x/identity/me', { headers: { Authorization: `Bearer ${token}` } }),
			new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('session check timed out')), CHECK_MS)))
		])
		return true
	} catch (err) {
		if ((err as { status?: unknown } | null)?.status === 401) {
			cookies.delete('connect.sid', { path: '/' })
			cookies.delete('me', { path: '/' })
		}
		return false
	} finally {
		clearTimeout(timer)
	}
}

// In a store that shows prices only to members (GoCommerce D449) a shopper the header shows as signed
// in must have a session the engine accepts, or every page says "Sign in to see prices" beside their
// Sign out. So, for a shopper the `me` cookie calls signed in: with no session cookie left (one an
// earlier check cleared before it also cleared `me`), `me` goes; with one, the engine is asked, and
// its 401 clears both. A slow engine or the connector's sign-in marker changes nothing.
export async function dropDeadSession(cookies: Cookies): Promise<void> {
	if (!cookies.get('me')) return
	if (!cookies.get('connect.sid')) return cookies.delete('me', { path: '/' })
	await liveSession(cookies)
}
