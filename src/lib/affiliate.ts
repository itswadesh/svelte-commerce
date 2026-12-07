// A store's creator links (GoCommerce D432). A creator's link is any page of the shop with
// ?ref=<slug>. While the store's Affiliates programme is on, the latest such arrival is kept in a
// first-party cookie for the store's window, and at checkout it names the creator against the
// shopper's cart, so the order placed from it earns that creator their commission. Only the slug and
// when the link was followed are kept; nothing about the shopper.

export const REF_COOKIE = 'gc_ref'

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export type Ref = { ref: string; at: Date }

/** The creator slug an address names, or null. */
export function refFromUrl(url: URL): string | null {
	const ref = url.searchParams.get('ref')?.trim().toLowerCase() ?? ''
	return ref.length >= 2 && ref.length <= 40 && SLUG.test(ref) ? ref : null
}

/** The cookie's value for an arrival by `ref` now: the slug and the time, in seconds. */
export const refCookieValue = (ref: string, now: Date) => `${ref}.${Math.floor(now.getTime() / 1000)}`

/** The arrival a cookie records, or null when it holds nothing readable or the window has passed. */
export function readRef(value: string | undefined | null, windowDays: number, now: Date): Ref | null {
	const m = /^([a-z0-9-]{2,40})\.(\d{9,11})$/.exec(value ?? '')
	if (!m || !SLUG.test(m[1])) return null
	const at = new Date(Number(m[2]) * 1000)
	const age = now.getTime() - at.getTime()
	if (age > windowDays * 86_400_000 || age < -3_600_000) return null
	return { ref: m[1], at }
}

type PublicPlugin = { key?: string; settings?: Record<string, unknown> }

/**
 * The store's window in days while the programme is on, or null while it is off. The engine lists
 * only switched-on plugins, so an absent key is off.
 */
export function affiliateWindow(plugins: PublicPlugin[] | null | undefined): number | null {
	const p = plugins?.find((x) => x?.key === 'affiliates')
	if (!p) return null
	const days = Math.round(Number(p.settings?.window_days ?? 30))
	return Number.isFinite(days) ? Math.min(Math.max(days, 1), 365) : 30
}

/** A minor-unit amount in the currency's major unit, for display only. */
export function fromMinor(amountMinor: number, currency: string): number {
	let digits = 2
	try {
		digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
	} catch {
		/* an unknown code keeps two */
	}
	return amountMinor / 10 ** digits
}
