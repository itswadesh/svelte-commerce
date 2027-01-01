/**
 * Buy now (GoCommerce ext/layouts, the product page's Product section, `buy_now`): a second button
 * beside Add to bag that adds the same line and goes straight to checkout, past the bag. The shop
 * switches it on in the panel under Themes › Product page › Product; it is off until then, and off
 * with no product page template at all.
 */
import type { ComposerLayout } from '$lib/composer/helpers.js'
import { TEMPLATE_CORE } from '$lib/composer/page-layout.js'

/**
 * Checkout's first step. The bag drawer's own Checkout comes here when the store skips the bag page
 * (the bag-drawer plugin), and a guest of a store with guest checkout off is sent to sign in from
 * here and brought back ((www)/+layout.server.ts).
 */
export const BUY_NOW_CHECKOUT = '/checkout/address'

/** Whether a Product section's settings switch Buy now on. Only a real true does: the engine sends a bool. */
export function buyNowOn(settings: Record<string, unknown> | null | undefined): boolean {
	return settings?.buy_now === true
}

/** The same, read from the product page template the page was drawn in. */
export function templateBuyNow(layout: ComposerLayout | null | undefined): boolean {
	const core = Array.isArray(layout?.sections) ? layout.sections.find((s) => s?.type === TEMPLATE_CORE.product) : undefined
	return buyNowOn(core?.settings)
}
