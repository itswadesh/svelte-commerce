import { afterEach, describe, expect, it, vi } from 'vitest'

// The engine's own list, which Stripe is added from, and the checkout that places it.
const engine = vi.hoisted(() => {
	const placed: { code: string; args: Record<string, unknown> }[] = []
	const answer = {
		orderNo: 'GC-000011',
		payment: { kind: 'redirect', provider: 'stripe', redirectUrl: 'https://checkout.stripe.com/c/pay/cs_test_1' as string | null }
	}
	const checkoutService = {
		listMethods: async () => ({
			methods: [
				{ code: 'cod', name: 'Cash on delivery' },
				{ code: 'stripe', name: 'Stripe' }
			]
		}),
		checkout: async (code: string, args: Record<string, unknown>) => {
			placed.push({ code, args })
			return answer
		}
	}
	return { placed, answer, checkoutService }
})
const toast = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock('$lib/core/services', () => ({ checkoutService: engine.checkoutService }))
vi.mock('$lib/core/services/index.js', () => ({ checkoutService: engine.checkoutService }))
vi.mock('$app/navigation', () => ({ goto: vi.fn() }))
vi.mock('svelte-sonner', () => ({ toast }))

const { offerStoreMethods, placeOrder, STRIPE } = await import('$lib/checkout/place-order')

const step = () => ({
	loadingForPaymentMethods: false,
	allPaymentMethods: [{ code: 'COD', engineCode: 'cod' }] as { code?: string; engineCode?: string }[],
	SELECTED_PG_CODE: 'COD',
	showError: false,
	errorMessage: '',
	showPaymentMethods: true,
	paymentLoader: false,
	placeOrder: vi.fn(),
	cartState: { cart: { id: 'cart_1', pickup: false } }
})
const settle = () => new Promise((r) => setTimeout(r, 0))
const quote = { expectShownTotal: () => {}, current: null } as never

const assign = vi.fn()
const realLocation = window.location
function stubLocation() {
	Object.defineProperty(window, 'location', { configurable: true, value: { origin: 'https://shop.example', assign } })
}

afterEach(() => {
	Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
	engine.placed.length = 0
	assign.mockReset()
	toast.error.mockReset()
})

describe('Stripe Checkout (D623)', () => {
	it('is offered from the engine list, under a code the live quote can ask the engine for', async () => {
		const pm = step()
		offerStoreMethods(pm)
		await settle()
		const stripe = pm.allPaymentMethods.find((m) => m.code === STRIPE)
		expect(stripe?.engineCode).toBe('stripe')
		// The connector's getQuote lower-cases the code and asks the engine for that method.
		expect(STRIPE.toLowerCase()).toBe(stripe?.engineCode)
	})

	it("sends the shopper to Stripe's page, to come back to this site", async () => {
		stubLocation()
		const pm = step()
		offerStoreMethods(pm)
		await settle()
		pm.SELECTED_PG_CODE = STRIPE
		await placeOrder(pm, quote)

		expect(engine.placed).toHaveLength(1)
		expect(engine.placed[0].code).toBe('stripe')
		expect(engine.placed[0].args).toMatchObject({
			cartId: 'cart_1',
			returnUrl: 'https://shop.example/checkout/success?cart_id=cart_1',
			paymentData: { cancel_url: 'https://shop.example/checkout/failed?cart_id=cart_1' }
		})
		expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1')
		// Core's own STRIPE branch is for another backend and is never reached.
		expect(pm.placeOrder).not.toHaveBeenCalled()
		expect(pm.paymentLoader).toBe(false)
	})

	it('says so when no payment page comes back', async () => {
		stubLocation()
		engine.answer.payment.redirectUrl = null
		const pm = step()
		pm.SELECTED_PG_CODE = STRIPE
		await placeOrder(pm, quote)
		engine.answer.payment.redirectUrl = 'https://checkout.stripe.com/c/pay/cs_test_1'

		expect(assign).not.toHaveBeenCalled()
		expect(toast.error).toHaveBeenCalledWith('The payment page did not open. Please try again.')
		expect(pm.paymentLoader).toBe(false)
	})
})
