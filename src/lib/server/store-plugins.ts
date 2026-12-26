import { services } from 'kitcommerce.config'
import { getRequestEvent } from '$app/server'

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

// The last answer a finished read gave for each host. A store turns the switch on or off now and then,
// not between one request and the next, and every read that finishes brings this up to date.
const lastKnown = new Map<string, boolean>()
// One entry per store a signed-in shopper has visited; a host nobody serves never gets this far.
const MAX_HOSTS = 5000
// How long a read in flight is waited on for a store this process has no answer for yet.
const FIRST_READ_MS = 1500

function requestHost(): string | undefined {
	try {
		return getRequestEvent().url.host
	} catch {
		return undefined
	}
}

// Whether a signed-in shopper's engine reads carry their session (GoCommerce D449), for handleFetch.
// handleFetch also sees the store-record reads themselves, and the connector shares one in-flight
// read per store: waiting on storeSwitches() from inside that read waited on itself, and every page
// of the store hung behind it (Suyaki, 11 Dec). So the record `handle` put in locals answers first;
// then a read already finished (the connector keeps it a minute).
//
// A read still in flight used to answer no, and that is most reads in a quiet store: the record is
// kept a minute, and a page drawn from server data (the home page's shelves, a product, reached by a
// tap rather than a reload) skips the closed-store check that reads it first. A shopper who had just
// signed up and came back a minute later saw "Sign in to see prices" on every card while signed in
// (26 Dec). Now it answers what the last finished read said for this host, and only a store this
// process has never read waits, and never past FIRST_READ_MS, so a read that is waiting on this very
// request costs that long once and never hangs the page.
export async function membersSeePrices(
	locals: { storeDetails?: object | null },
	read: () => Promise<StoreSwitches> = storeSwitches,
	host: () => string | undefined = requestHost
): Promise<boolean> {
	const key = host()
	const note = (switches: StoreSwitches | undefined) => {
		const on = switches?.pricesForMembers?.active === true
		if (key) {
			if (lastKnown.size >= MAX_HOSTS && !lastKnown.has(key)) lastKnown.clear()
			lastKnown.set(key, on)
		}
		return on
	}
	if (locals.storeDetails) return note((locals.storeDetails as { plugins?: StoreSwitches }).plugins)
	const answer = read().then(note, () => undefined)
	const known = key === undefined ? undefined : lastKnown.get(key)
	let timer: ReturnType<typeof setTimeout> | undefined
	// A finished read settles in microtasks, before a zero timer fires; one in flight does not.
	const wait = (ms: number) => new Promise<undefined>((done) => (timer = setTimeout(() => done(undefined), ms)))
	try {
		const now = await Promise.race([answer, wait(0)])
		if (now !== undefined) return now
		clearTimeout(timer)
		if (known !== undefined) return known
		return (await Promise.race([answer, wait(FIRST_READ_MS)])) ?? false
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
