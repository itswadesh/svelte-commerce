import { parseConsent, savedConsent } from '$lib/consent'
import { tableMetadata } from '$lib/order/table'

/**
 * What a checkout this storefront places itself sends as `metadata`: the table this visit is at,
 * and the shopper's cookie choice as `consent` ({ ad_storage, analytics_storage }), which the order
 * keeps as the answer it was placed under. The engine keeps an ad network's browser identifiers on
 * the order, and sends its server-side purchase, only when that choice says `ad_storage: granted`
 * (GoCommerce `RegisterConsentedMetadata`). No choice sends no `consent`, which the engine reads as a no.
 */
export function checkoutMetadata(): { table?: string; consent?: Record<string, string> } | undefined {
	const consent = parseConsent(savedConsent())
	const table = tableMetadata()
	if (!consent && !table) return undefined
	return { ...table, ...(consent ? { consent } : {}) }
}
