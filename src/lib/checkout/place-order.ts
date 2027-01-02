import { goto } from '$app/navigation'
import { toast } from 'svelte-sonner'
import { cartService, checkoutService } from '$lib/core/services'
import { REF_COOKIE } from '$lib/affiliate'
import { coveredByGiftCard } from '$lib/utils/price'
import { offerEngineMethod, offerWhatsApp, placeWhatsAppOrder, WHATSAPP } from '$lib/checkout/whatsapp'
import type { LiveQuote } from '$lib/checkout/quote.svelte'
import { keepTableOnCart } from '$lib/order/table'
import { checkoutMetadata } from '$lib/checkout/metadata'
import { BRAINTREE, canPayByBraintree, cardPayment, openCardSession } from '$lib/checkout/braintree.svelte'
import { METHOD_UNAVAILABLE, refreshMethods } from '$lib/checkout/method-list'
import { checkoutProblem } from '$lib/checkout/problem.svelte'

// What placing an order needs from core's PaymentModule. Shared by the payment step and the
// one-page checkout (GoCommerce D328), so the two layouts place an order the same way.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PaymentModule = any

export const UPI = 'UPI'
export const PARTIAL = 'COD_PARTIAL'
export const PAY_AT_SHOP = 'PAY_AT_SHOP'
/**
 * Stripe Checkout (GoCommerce D623): card, Apple Pay and Google Pay on Stripe's own page. The
 * connector leaves Stripe out of its list, so it is added from the engine's. Its code is the engine's
 * upper-cased, as UPI's is, because the live quote asks the engine for the method by that code in
 * lower case. The step places it here, before core's PaymentModule, whose own STRIPE branch is for
 * another backend.
 */
export const STRIPE = 'STRIPE'

/**
 * Once the connector's list is in, Order on WhatsApp (D255) and Pay by UPI (D277) join it when the
 * store has them on, and Pay at the shop does while the shopper is collecting the order: the engine
 * marks it pickup_only and refuses it for a delivery, so it leaves the list again when they switch
 * back to delivery. Cash on delivery does the reverse while the store has Pay at the shop (D402).
 * Call inside an $effect.
 */
export function offerStoreMethods(paymentModule: PaymentModule) {
	if (paymentModule.loadingForPaymentMethods) return
	offerWhatsApp(paymentModule)
	offerEngineMethod(paymentModule, 'upi', UPI, 'Pay the store from your UPI app: scan a QR code or pay its UPI ID, then enter the UPI reference.', '/payment/upi.svg')
	offerEngineMethod(paymentModule, 'stripe', STRIPE, "Pay by card, Apple Pay or Google Pay on Stripe's checkout page.", '/payment/card.svg')
	if (canPayByBraintree()) offerEngineMethod(paymentModule, 'braintree', BRAINTREE, 'Pay by credit or debit card on this page.', '/payment/card.svg')
	if (paymentModule.cartState?.cart?.pickup) {
		offerEngineMethod(paymentModule, 'pay_at_shop', PAY_AT_SHOP, 'Pay when you collect your order from the shop. Nothing is charged now.', '/payment/cod.svg')
	} else if (paymentModule.allPaymentMethods?.some((m: { code?: string }) => m.code === PAY_AT_SHOP)) {
		paymentModule.allPaymentMethods = paymentModule.allPaymentMethods.filter((m: { code?: string }) => m.code !== PAY_AT_SHOP)
		if (paymentModule.SELECTED_PG_CODE === PAY_AT_SHOP) paymentModule.SELECTED_PG_CODE = paymentModule.allPaymentMethods[0]?.code ?? ''
	}
	holdDeliveryOnly(paymentModule, !!paymentModule.cartState?.cart?.pickup)
}

/**
 * What a cash-on-delivery refusal holds for: the PIN code, the total, and whether the order is
 * collected. A refusal for a pickup (GoCommerce D402: cash on delivery is for delivered orders while
 * the store takes payment at the shop) says nothing about a delivery to the same PIN for the same
 * total, so switching to home delivery must bring cash on delivery back.
 */
export function codRefusalKey(cart: { pickup?: boolean; total?: unknown; shippingAddress?: { zip?: unknown } | null } | null | undefined) {
	return `${cart?.shippingAddress?.zip ?? ''}|${cart?.total ?? ''}|${cart?.pickup ? 'pickup' : 'delivery'}`
}

// The connector's codes for the engine's cash-on-delivery methods.
const DELIVERY_ONLY: Record<string, string> = { cod: 'COD', cod_partial: PARTIAL }

/**
 * While the store takes payment at the shop, the engine marks cash on delivery delivery_only
 * (GoCommerce D402) and refuses it for a pickup: a shopper collecting the order pays at the counter
 * with no charge. Those methods are set aside for a pickup and put back for a delivery. The
 * connector lists them once per page, so they are parked on the payment step, not dropped.
 */
async function holdDeliveryOnly(pm: PaymentModule, pickup: boolean) {
	const parked: { code?: string }[] = pm.parkedForDelivery ?? []
	if (!pickup) {
		if (!parked.length) return
		pm.parkedForDelivery = []
		pm.allPaymentMethods = [...parked, ...(pm.allPaymentMethods ?? []).filter((m: { code?: string }) => !parked.some((p) => p.code === m.code))]
		return
	}
	const svc = checkoutService as unknown as { listMethods?: () => Promise<{ methods: { code: string; delivery_only?: boolean }[] }> }
	if (!svc.listMethods) return
	const engine = await svc.listMethods().catch(() => null)
	const codes = (engine?.methods ?? []).filter((m) => m.delivery_only).map((m) => DELIVERY_ONLY[m.code]).filter(Boolean)
	// The shopper may have switched back to delivery while the list was being read.
	if (!codes.length || !pm.cartState?.cart?.pickup) return
	const leaving = (pm.allPaymentMethods ?? []).filter((m: { code?: string }) => codes.includes(m.code ?? ''))
	if (!leaving.length) return
	pm.parkedForDelivery = [...parked, ...leaving]
	pm.allPaymentMethods = pm.allPaymentMethods.filter((m: { code?: string }) => !codes.includes(m.code ?? ''))
	if (codes.includes(pm.SELECTED_PG_CODE)) pm.SELECTED_PG_CODE = pm.allPaymentMethods[0]?.code ?? ''
}

// `placeOrder` sets `paymentLoader = true` up front, but its "gateway not ready yet" branches
// (Razorpay flips `razorpayReady` a second after its script loads; Affirm checks a global) only
// toast and return — the reset lives in the success path's `finally`. Tapping Confirm Order too
// early therefore left the button spinning and disabled forever, with no way to place the order
// short of a full reload. Clearing it here covers every early-return branch at once. On the
// success path the reset is harmless: the flow has either navigated away or handed off to the
// gateway's own modal, which is the active UI at that point.
export async function placeOrder(paymentModule: PaymentModule, quote: LiveQuote) {
	try {
		await attempt(paymentModule, quote)
	} finally {
		// 422 payment_method_unavailable: the gateway would not take this total or country. The engine's
		// sentence is already in the notice (engine-error.ts); the list is asked again so the method
		// that cannot be paid is no longer offered.
		if (checkoutProblem.code === METHOD_UNAVAILABLE) await refreshMethods(paymentModule)
	}
}

async function attempt(paymentModule: PaymentModule, quote: LiveQuote) {
	quote.expectShownTotal(paymentModule.cartState.cart?.id)
	await attachCreator(paymentModule.cartState.cart?.id)
	await keepTableOnCart(paymentModule.cartState.cart?.id, (args) => (cartService as any).updateCart2(args))
	try {
		if (coveredByGiftCard(quote.current)) return await placeCovered(paymentModule, quote)
		if (paymentModule.SELECTED_PG_CODE === WHATSAPP) return await placeWhatsApp(paymentModule)
		if (paymentModule.SELECTED_PG_CODE === UPI) return await placeUpi(paymentModule)
		if (paymentModule.SELECTED_PG_CODE === PAY_AT_SHOP) return await placeAtShop(paymentModule)
		if (paymentModule.SELECTED_PG_CODE === PARTIAL) return await placePartialCod(paymentModule)
		if (paymentModule.SELECTED_PG_CODE === STRIPE) return await placeStripe(paymentModule)
		if (paymentModule.SELECTED_PG_CODE === BRAINTREE) return await placeBraintree(paymentModule)
		await paymentModule.placeOrder()
	} finally {
		paymentModule.paymentLoader = false
	}
}

const success = (orderNo: string, cartId?: string) =>
	goto(`/checkout/success?order_no=${encodeURIComponent(orderNo)}&cart_id=${encodeURIComponent(cartId ?? '')}`)

/**
 * A gift card that pays for everything (D250). The engine marks the order paid with no gateway
 * step, whichever switched-on method it is placed under, so it goes under the one the total was
 * quoted for, or else one that adds no charge: a method's fee would move the total off zero.
 */
async function placeCovered(paymentModule: PaymentModule, quote: LiveQuote) {
	const cartId = paymentModule.cartState.cart?.id
	const methods: { code: string; engineCode?: string; fee?: number }[] = paymentModule.allPaymentMethods ?? []
	const method = methods.find((m) => m.code === quote.method) ?? methods.find((m) => !(Number(m.fee) > 0)) ?? methods[0]
	const svc = checkoutService as unknown as { checkout: (code: string, args: { cartId?: string; metadata?: object }) => Promise<{ orderNo: string }> }
	paymentModule.paymentLoader = true
	try {
		const placed = await svc.checkout(method?.engineCode || method?.code || 'cod', { cartId, metadata: checkoutMetadata() })
		await success(placed.orderNo, cartId)
	} catch (err) {
		toast.error((err as Error)?.message || 'Your order could not be placed. Please try again.')
	}
}

/** Order on WhatsApp: the success page then offers the chat with the order written in. */
async function placeWhatsApp(paymentModule: PaymentModule) {
	const cartId = paymentModule.cartState.cart?.id
	paymentModule.paymentLoader = true
	try {
		await success(await placeWhatsAppOrder(cartId), cartId)
	} catch (err) {
		toast.error((err as Error)?.message || 'Your order could not be placed. Please try again.')
	}
}

/** Pay by UPI: the success page then shows the QR code, the app button and the reference box. */
async function placeUpi(paymentModule: PaymentModule) {
	const cartId = paymentModule.cartState.cart?.id
	const svc = checkoutService as unknown as { checkout: (code: string, args: { cartId?: string; metadata?: object }) => Promise<{ orderNo: string }> }
	paymentModule.paymentLoader = true
	try {
		const placed = await svc.checkout('upi', { cartId, metadata: checkoutMetadata() })
		await success(placed.orderNo, cartId)
	} catch (err) {
		toast.error((err as Error)?.message || 'Your order could not be placed. Please try again.')
	}
}

/** Pay at the shop: placed with nothing to pay now; the shop marks it paid at the counter. */
async function placeAtShop(paymentModule: PaymentModule) {
	const cartId = paymentModule.cartState.cart?.id
	const svc = checkoutService as unknown as { checkout: (code: string, args: { cartId?: string; metadata?: object }) => Promise<{ orderNo: string }> }
	paymentModule.paymentLoader = true
	try {
		const placed = await svc.checkout('pay_at_shop', { cartId, metadata: checkoutMetadata() })
		await success(placed.orderNo, cartId)
	} catch (err) {
		toast.error((err as Error)?.message || 'Your order could not be placed. Please try again.')
	}
}

/**
 * Stripe Checkout: the engine opens a Checkout Session for the order and answers with Stripe's page.
 * The shopper comes back to the success page, which waits for Stripe's webhook to mark the order
 * paid, or to the failed page when they back out. Both are this site's own addresses, the only ones
 * the engine lets Stripe send a shopper to.
 */
async function placeStripe(paymentModule: PaymentModule) {
	const cartId = paymentModule.cartState.cart?.id ?? ''
	const back = `cart_id=${encodeURIComponent(cartId)}`
	const origin = window.location.origin
	const svc = checkoutService as unknown as {
		checkout: (
			code: string,
			args: { cartId?: string; returnUrl?: string; paymentData?: Record<string, string>; metadata?: object }
		) => Promise<PaymentAnswer>
	}
	paymentModule.paymentLoader = true
	try {
		const placed = await svc.checkout('stripe', {
			cartId,
			returnUrl: `${origin}/checkout/success?${back}`,
			paymentData: { cancel_url: `${origin}/checkout/failed?${back}` },
			metadata: checkoutMetadata()
		})
		const url = placed.payment?.kind === 'redirect' ? placed.payment.redirectUrl : null
		if (!url) throw new Error('The payment page did not open. Please try again.')
		window.location.assign(url)
	} catch (err) {
		toast.error((err as Error)?.message || 'Your order could not be placed. Please try again.')
	}
}

/**
 * Braintree: the engine places the order and answers the Drop-in's client token; the checkout
 * layout's card dialog takes the card and charges it. Closing the dialog leaves the order unpaid,
 * and placing it again reopens the same order under the same checkout key.
 */
async function placeBraintree(paymentModule: PaymentModule) {
	const cartId = paymentModule.cartState.cart?.id ?? ''
	paymentModule.paymentLoader = true
	try {
		cardPayment.session = await openCardSession(cartId)
	} catch (err) {
		toast.error((err as Error)?.message || 'Your order could not be placed. Please try again.')
	}
}

/** The card dialog's way on once Braintree took the payment, as every other method's. */
export const cardPaid = (orderNo: string, cartId?: string) => {
	cardPayment.session = null
	return success(orderNo, cartId)
}

/**
 * Part-paid cash on delivery (GoCommerce D297). The engine names the gateway that takes the
 * advance, Razorpay or Cashfree, and this runs that gateway's own window for the advance alone,
 * as core's PaymentModule does for the gateway's own method; the rest is paid in cash.
 */
type Advance =
	| { gateway: 'razorpay'; order_no: string; id: string; key_id: string; amount: number; currency: string }
	| { gateway: 'cashfree'; order_no: string; payment_session_id: string; environment?: string }
async function placePartialCod(paymentModule: PaymentModule) {
	const cartId = paymentModule.cartState.cart?.id ?? ''
	const cart = paymentModule.cartState.cart as { name?: string; phone?: string; email?: string; shippingAddress?: { phone?: string; email?: string; firstName?: string } } | undefined
	const svc = checkoutService as unknown as { checkoutCodPartial: (args: { cartId?: string; origin?: string }) => Promise<Advance> }
	paymentModule.paymentLoader = true
	try {
		const pay = await svc.checkoutCodPartial({ cartId, origin: window.location.origin })
		await openGateway(pay, {
			description: `Advance for order #${pay.order_no}`,
			prefill: {
				name: cart?.name || cart?.shippingAddress?.firstName || '',
				contact: cart?.phone || cart?.shippingAddress?.phone || '',
				email: cart?.email || cart?.shippingAddress?.email || ''
			},
			paid: () => goto(`/checkout/process?pg=${pay.gateway}&order_no=${encodeURIComponent(pay.order_no)}&cart_id=${encodeURIComponent(cartId)}`)
		})
	} catch (err) {
		toast.error((err as Error)?.message || 'Your order could not be placed. Please try again.')
	}
}

/**
 * Runs the gateway's own window, Razorpay's or Cashfree's, as core's PaymentModule does for the
 * gateway's own method, and calls `paid` once it closes with a payment. The engine learns of the
 * payment from the gateway itself.
 */
async function openGateway(pay: Advance, { description, prefill, paid }: { description: string; prefill?: Record<string, string>; paid: () => unknown }) {
	const w = window as unknown as {
		Razorpay?: new (o: object) => { open(): void }
		Cashfree?: (o: object) => { checkout(o: object): Promise<{ error?: { message?: string }; paymentDetails?: unknown }> }
	}
	if (pay.gateway === 'razorpay') {
		if (!w.Razorpay) await loadScript('https://checkout.razorpay.com/v1/checkout.js')
		if (!w.Razorpay) throw new Error('The payment window could not be loaded. Please try again.')
		new w.Razorpay({ key: pay.key_id, amount: pay.amount, currency: pay.currency, order_id: pay.id, description, handler: () => paid(), prefill }).open()
		return
	}
	// The same script core's PaymentModule loads for Cashfree.
	if (!w.Cashfree) await loadScript('https://sdk.cashfree.com/js/v3/cashfree.js')
	if (!w.Cashfree) throw new Error('The payment window could not be loaded. Please try again.')
	const result = await w.Cashfree({ mode: pay.environment === 'sandbox' ? 'sandbox' : 'production' }).checkout({
		paymentSessionId: pay.payment_session_id,
		redirectTarget: '_modal'
	})
	if (result.error) toast.error(result.error.message || 'Payment closed or failed')
	if (result.paymentDetails) await paid()
}

/** The engine's answer when it asks for a payment: `checkoutService.checkout`'s shape. */
export type PaymentAnswer = {
	orderNo: string
	payment: { kind: string; provider?: string; redirectUrl?: string | null; clientData?: Record<string, any> | null }
}

/**
 * Opens a payment the engine asked for outside the cart, such as the difference on an exchange for a
 * dearer item (GoCommerce D489): its hosted page, or Razorpay's or Cashfree's window as at checkout.
 * `paid` runs once the window closes with a payment, or at once when there is nothing to pay.
 */
export async function openPayment(answer: PaymentAnswer, { description, paid }: { description: string; paid: () => unknown }) {
	const { kind, provider, redirectUrl } = answer.payment
	const data = answer.payment.clientData ?? {}
	const gateway = data.gateway || provider
	if (kind === 'redirect' && redirectUrl) return void window.location.assign(redirectUrl)
	if (kind === 'none') return void (await paid())
	// Razorpay's Hosted Checkout answers 'redirect' with no page address: the same Razorpay order
	// opens in Razorpay's own window, which takes it whatever the store's Hosted setting is.
	if ((kind === 'client_action' || kind === 'redirect') && gateway === 'razorpay' && data.razorpay_order_id) {
		const pay: Advance = { gateway, order_no: answer.orderNo, id: data.razorpay_order_id, key_id: data.key_id, amount: Number(data.amount), currency: data.currency }
		return openGateway(pay, { description, paid })
	}
	if (kind === 'client_action' && gateway === 'cashfree' && data.payment_session_id) {
		const pay: Advance = { gateway, order_no: answer.orderNo, payment_session_id: data.payment_session_id, environment: data.environment }
		return openGateway(pay, { description, paid })
	}
	throw new Error('The payment page did not open. Please try again.')
}

function loadScript(src: string) {
	return new Promise<void>((resolve) => {
		const script = document.createElement('script')
		script.src = src
		script.onload = script.onerror = () => resolve()
		document.head.appendChild(script)
	})
}

/**
 * Names the creator whose link brought the shopper against the cart, before any payment path
 * places the order from it (GoCommerce D432). Only when this site kept such a link; a failure here
 * never stops the order.
 */
export async function attachCreator(
	cartId: string | undefined,
	doc: Pick<Document, 'cookie'> | undefined = globalThis.document,
	fetchFn: typeof fetch = fetch
) {
	if (!cartId || !doc?.cookie.split(/;\s*/).some((c) => c.startsWith(`${REF_COOKIE}=`))) return
	await fetchFn('/x/affiliates/cart', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ cart: cartId }),
		signal: AbortSignal.timeout(5000)
	}).catch(() => undefined)
}
