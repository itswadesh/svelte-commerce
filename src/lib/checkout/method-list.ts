import { paymentMethodService } from '$lib/core/services'

/**
 * The payment methods the engine will take for this cart, asked again.
 *
 * A gateway has an amount range and a set of countries it serves (GoCommerce core/payment_availability.go),
 * and the engine leaves out a method whose gateway would refuse the cart, but only when the list is asked
 * for that cart (`GET /api/checkout?cart=`). The connector's list asks for the cart it has stored, so the
 * list read when the step opens is right for the total it opened with. A coupon, a shipping choice or a
 * gift card moves the total afterwards, so the step asks again, and again when Pay answers 422
 * `payment_method_unavailable` (the list was for an older total).
 *
 * The cart id is passed as `cartId`. A connector older than 0.128 does not read it and answers the
 * store's whole list, which is what it answered before, so nothing breaks there; the PR notes the
 * minimum. The methods the store adds around the connector's list (place-order.ts offerStoreMethods)
 * are put back by that effect once this list is in.
 */
export const METHOD_UNAVAILABLE = 'payment_method_unavailable'

type Step = {
	allPaymentMethods: { code?: string }[]
	SELECTED_PG_CODE: string
	loadingForPaymentMethods?: boolean
	cartState?: { cart?: { id?: string; total?: unknown; shippingAddress?: { countryCode?: string; country?: string } | null } | null }
}

// What each step's list was last read for.
const readFor = new WeakMap<object, string>()

// Only the newest answer is applied: a total that moves twice in a row asks twice.
let latest = 0

export async function refreshMethods(pm: Step): Promise<void> {
	const cartId = pm.cartState?.cart?.id
	if (!cartId) return
	const mine = ++latest
	const answer = await paymentMethodService.list({ cartId }).catch(() => null)
	const data = answer?.data as { code?: string }[] | undefined
	// A failed read leaves the list as it was; an older answer must not overwrite a newer one.
	if (!data || mine !== latest) return
	pm.allPaymentMethods = data
	if (!data.some((m) => m.code === pm.SELECTED_PG_CODE)) pm.SELECTED_PG_CODE = data.length === 1 ? (data[0].code ?? '') : ''
}

/** Asks again whenever the cart's total or delivery country changes after the list is in. Call inside an $effect. */
export function keepMethodsFresh(pm: Step) {
	const total = pm.cartState?.cart?.total
	const cartId = pm.cartState?.cart?.id
	if (pm.loadingForPaymentMethods || !cartId) return
	const ship = pm.cartState?.cart?.shippingAddress
	const key = `${cartId}|${total ?? ''}|${ship?.countryCode ?? ship?.country ?? ''}`
	const seen = readFor.get(pm)
	readFor.set(pm, key)
	// The first run records the total the list was read for; only a later change asks again.
	if (seen === undefined || seen === key) return
	void refreshMethods(pm)
}
