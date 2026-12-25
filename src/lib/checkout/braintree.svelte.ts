import { checkoutService } from '$lib/core/services'

/**
 * Braintree (GoCommerce ext/payments-braintree) has no hosted page: the engine places the order and
 * answers a client token, the shopper types the card into Braintree's Drop-in on this page, and the
 * nonce the Drop-in hands back is charged through the engine. The connector leaves it out of its
 * list, since its flow is a form here and not a redirect, so the payment step adds it from the
 * engine's own list, as it does Stripe. Its code is the engine's upper-cased: the live quote asks
 * the engine for the method by that code in lower case.
 */
export const BRAINTREE = 'BRAINTREE'

/** Braintree's own Drop-in build, loaded only once a shopper has chosen Braintree and placed the order. */
export const DROPIN_SRC = 'https://js.braintreegateway.com/web/dropin/1.48.0/js/dropin.min.js'

export type CardSession = { orderNo: string; reference: string; clientToken: string; cartId: string }

/** The order waiting for its card, which the checkout layout's card dialog opens on. */
export const cardPayment = $state<{ session: CardSession | null }>({ session: null })

type Braintree = {
	checkoutBraintree?: (args: { cartId?: string }) => Promise<{ orderNo: string; reference: string; clientToken: string }>
	chargeBraintree?: (args: { reference: string; nonce: string }) => Promise<{ orderNo: string; paymentStatus: string }>
}
const svc = checkoutService as unknown as Braintree

/** Whether this storefront's connector can place and charge a Braintree order (0.119.0 or later). */
export const canPayByBraintree = () => typeof svc.checkoutBraintree === 'function' && typeof svc.chargeBraintree === 'function'

/**
 * Places the order and answers what the Drop-in opens with. Asked again after a declined card: the
 * engine then opens a new attempt on the same order, since a charged attempt cannot be charged twice.
 */
export async function openCardSession(cartId: string): Promise<CardSession> {
	if (!svc.checkoutBraintree) throw new Error('Card payments are not available here yet.')
	const placed = await svc.checkoutBraintree({ cartId })
	return { orderNo: placed.orderNo, reference: placed.reference, clientToken: placed.clientToken, cartId }
}

/** Charges the nonce. A refusal is the engine's sentence, Braintree's reason included. */
export async function chargeCard(session: CardSession, nonce: string) {
	if (!svc.chargeBraintree) throw new Error('Card payments are not available here yet.')
	return svc.chargeBraintree({ reference: session.reference, nonce })
}

export type DropinInstance = {
	requestPaymentMethod(): Promise<{ nonce: string }>
	teardown(): Promise<void>
}
export type Dropin = { create(options: Record<string, unknown>): Promise<DropinInstance> }

let loading: Promise<Dropin> | null = null

/** Braintree's Drop-in script, added to the page once and only when asked for. */
export function loadDropin(doc: Document = document): Promise<Dropin> {
	const ready = () => (globalThis as { braintree?: { dropin?: Dropin } }).braintree?.dropin
	const now = ready()
	if (now) return Promise.resolve(now)
	loading ??= new Promise<Dropin>((resolve, reject) => {
		const script = doc.createElement('script')
		script.src = DROPIN_SRC
		script.async = true
		script.onload = () => {
			const dropin = ready()
			if (dropin) resolve(dropin)
			else reject(new Error('The card form did not load.'))
		}
		script.onerror = () => reject(new Error('The card form did not load.'))
		doc.head.appendChild(script)
	}).catch((err) => {
		// A failed load is tried again on the next attempt, not remembered.
		loading = null
		throw err
	})
	return loading
}
