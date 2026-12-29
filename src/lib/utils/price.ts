import { formatPrice as coreFormatPrice } from '$lib/core/utils'
import { shopperPrice } from './price-text'

/** What a guest of a members-only shop reads where a price would be (GoCommerce D449). */
export const SIGN_IN_FOR_PRICES = 'Sign in to see prices'

/**
 * Every price a shopper reads: core's symbol and layout, with the amount as `shopperPrice` writes it.
 * Null is a price the engine kept from a guest of a members-only shop (GoCommerce D449); no store
 * otherwise has one, so only that guest reads the sign-in line.
 */
export function formatPrice(price: number | null, currencyCode: string): string {
	if (price === null) return SIGN_IN_FOR_PRICES
	return shopperPrice(coreFormatPrice(price, currencyCode), price, currencyCode)
}

export type PaymentFee = { label: string; amount: number }

export function paymentFee(method?: { name?: string; fee?: number | null } | null): PaymentFee | null {
	const amount = Number(method?.fee)
	return amount > 0 ? { label: `${method?.name} charge`, amount } : null
}

export function totalWithFee(total: number | null | undefined, fee: PaymentFee | null): number {
	return (Number(total) || 0) + (fee?.amount ?? 0)
}

export function taxIsPending(includesTax: boolean | null | undefined, cart?: { tax?: number | null; taxIncluded?: boolean | null } | null): boolean {
	return cart?.taxIncluded === false && includesTax !== true && !(Number(cart.tax) > 0)
}

export function totalLabel(shippingResolved: boolean, taxPending: boolean): string {
	if (!shippingResolved) return 'Estimated total'
	return taxPending ? 'Total before tax' : 'Total'
}

export function addedTax(order?: { tax?: number | null; taxIncluded?: boolean | null } | null): number {
	return order?.taxIncluded === false ? Math.max(0, Number(order.tax) || 0) : 0
}

export type QuotedCoupon = { code: string; autoApplied: boolean; freeShipping: boolean }

/** What checkout would charge, as a connector that can quote gives it: the order's own names. */
export type CheckoutQuote = {
	subtotal: number
	shippingCharges: number
	discount: number
	coupon: QuotedCoupon | null
	tax: number
	taxIncluded: boolean
	codCharges: number
	/** What gift wrapping adds (GoCommerce D429); null or absent when not asked for, 0 when free. */
	giftWrap?: number | null
	/** What a gift card on the cart pays (GoCommerce D250); `total` is what is left for the payment method. */
	giftCard?: QuotedGiftCard | null
	/** What the shopper's reward points pay (GoCommerce D454), before any gift card: how many the engine spent and their value. */
	points?: QuotedPoints | null
	/** What the shopper's store credit pays (GoCommerce D488), after any gift card; null or absent when none. */
	storeCredit?: number | null
	/** The store's Round Off (GoCommerce D576), already inside `total`; null or absent when it does not round. */
	roundOff?: number | null
	total: number
	/** The split, quoted for part-paid cash on delivery alone (GoCommerce D297). */
	partialCod?: PartialCodSplit | null
}

/** What part-paid cash on delivery takes online now and in cash at the door (GoCommerce D297). */
export type PartialCodSplit = { payNow: number; payOnDelivery: number; refundNote: string }

/**
 * The split to show beside part-paid cash on delivery, or null where checkout would refuse it.
 * The quote's own once it was asked for this method; until then the advance against the total on
 * screen with this method's charge in place of the one quoted. Checkout offers it only on a total
 * of at least `minTotal`, twice the advance, so below that it is not offered at all.
 */
export function partialCodSplit(
	method: { advance?: number | null; minTotal?: number | null; fee?: number | null; refundNote?: string | null } | null | undefined,
	quote: CheckoutQuote | null | undefined,
	quotedForMethod: boolean,
	cartTotal: number | null | undefined
): PartialCodSplit | null {
	if (quotedForMethod && quote?.partialCod) return quote.partialCod
	const advance = Number(method?.advance)
	if (!(advance > 0)) return null
	const base = quote ? Number(quote.total) - (Number(quote.codCharges) || 0) : Number(cartTotal) || 0
	const total = base + (Number(method?.fee) > 0 ? Number(method?.fee) : 0)
	if (total < (Number(method?.minTotal) || 2 * advance)) return null
	return { payNow: advance, payOnDelivery: Math.round((total - advance) * 100) / 100, refundNote: method?.refundNote ?? '' }
}

export type QuotedGiftCard = { last4: string; amount: number }

/** Reward points on a quote (GoCommerce D454): how many the engine spends and what they pay. The engine's figures, never ours. */
export type QuotedPoints = { used: number; amount: number }

/** True when a gift card leaves nothing for a payment method to collect. */
// Store credit pays the same way (D488): the engine marks a zero total paid with no gateway step.
export const coveredByGiftCard = (quote?: CheckoutQuote | null): boolean =>
	(!!quote?.giftCard || Number(quote?.storeCredit) > 0 || Number(quote?.points?.used) > 0) && Number(quote?.total) === 0

/** What pays for an order nothing is left on, in words: "Gift card …1234 and reward points". */
export function coveredBy(figures: { giftCard?: QuotedGiftCard | null; points?: QuotedPoints | null; storeCredit?: number | null }): string[] {
	return [
		figures.points?.used ? 'Reward points' : '',
		figures.giftCard ? `Gift card …${figures.giftCard.last4}` : '',
		figures.storeCredit ? 'Store credit' : ''
	].filter(Boolean)
}

export function checkoutFigures(
	cart:
		| {
				subtotal?: number | null
				discountAmount?: number | null
				shippingCharges?: number | null
				tax?: number | null
				taxIncluded?: boolean | null
				total?: number | null
		  }
		| null
		| undefined,
	method: { name?: string; fee?: number | null } | null | undefined,
	includesTax: boolean | null | undefined,
	quote: CheckoutQuote | null | undefined
): {
	subtotal?: number | null
	discount?: number | null
	coupon: QuotedCoupon | null
	shipping?: number | null
	fee: PaymentFee | null
	tax?: number | null
	giftWrap: number | null
	giftCard: QuotedGiftCard | null
	points: QuotedPoints | null
	storeCredit: number | null
	roundOff: number | null
	total: number
	taxPending: boolean
} {
	if (!quote) {
		const fee = paymentFee(method)
		return {
			subtotal: cart?.subtotal,
			discount: cart?.discountAmount,
			coupon: null,
			shipping: cart?.shippingCharges,
			fee,
			tax: cart?.tax,
			giftWrap: null,
			giftCard: null,
			points: null,
			storeCredit: null,
			roundOff: null,
			total: totalWithFee(cart?.total, fee),
			taxPending: taxIsPending(includesTax, cart)
		}
	}
	return {
		subtotal: quote.subtotal,
		discount: quote.discount,
		coupon: quote.coupon,
		shipping: quote.shippingCharges,
		fee: paymentFee({ name: method?.name, fee: quote.codCharges }),
		tax: addedTax(quote),
		giftWrap: quote.giftWrap ?? null,
		giftCard: quote.giftCard ?? null,
		points: quote.points?.used ? quote.points : null,
		storeCredit: quote.storeCredit || null,
		roundOff: quote.roundOff || null,
		total: quote.total,
		taxPending: false
	}
}
