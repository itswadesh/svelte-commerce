import { describe, expect, it, vi } from 'vitest'

// The engine's own list, which Pay at the shop is added from, and the checkout that places it.
const engine = vi.hoisted(() => {
	const placed: string[] = []
	const checkoutService = {
		listMethods: async () => ({
			methods: [
				{ code: 'cod', name: 'Cash on delivery' },
				{ code: 'pay_at_shop', name: 'Pay at the shop' }
			]
		}),
		checkout: async (code: string) => {
			placed.push(code)
			return { orderNo: 'GC-000009' }
		}
	}
	return { placed, checkoutService }
})
vi.mock('$lib/core/services', () => ({ checkoutService: engine.checkoutService }))
vi.mock('$lib/core/services/index.js', () => ({ checkoutService: engine.checkoutService }))
vi.mock('$app/navigation', () => ({ goto: vi.fn() }))
vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn() } }))

const { offerStoreMethods, placeOrder, PAY_AT_SHOP } = await import('$lib/checkout/place-order')

const step = (pickup: boolean) => ({
	loadingForPaymentMethods: false,
	allPaymentMethods: [{ code: 'COD', engineCode: 'cod' }] as { code?: string; engineCode?: string }[],
	SELECTED_PG_CODE: 'COD',
	showError: false,
	errorMessage: '',
	showPaymentMethods: true,
	paymentLoader: false,
	cartState: { cart: { id: 'cart_1', pickup } }
})
const settle = () => new Promise((r) => setTimeout(r, 0))
const codes = (pm: ReturnType<typeof step>) => pm.allPaymentMethods.map((m) => m.code)

describe('Pay at the shop', () => {
	it('is offered only while the shopper is collecting the order', async () => {
		const delivery = step(false)
		offerStoreMethods(delivery)
		await settle()
		expect(codes(delivery)).not.toContain(PAY_AT_SHOP)

		const pickup = step(true)
		offerStoreMethods(pickup)
		await settle()
		expect(codes(pickup)).toContain(PAY_AT_SHOP)

		// Back to delivery: it leaves the list, and a choice of it does not stay selected.
		pickup.SELECTED_PG_CODE = PAY_AT_SHOP
		pickup.cartState.cart.pickup = false
		offerStoreMethods(pickup)
		expect(codes(pickup)).not.toContain(PAY_AT_SHOP)
		expect(pickup.SELECTED_PG_CODE).toBe('COD')
	})

	it('places the order with the engine as pay_at_shop', async () => {
		const pm = step(true)
		offerStoreMethods(pm)
		await settle()
		pm.SELECTED_PG_CODE = PAY_AT_SHOP
		await placeOrder(pm, { expectShownTotal: () => {}, current: null } as never)
		expect(engine.placed).toEqual(['pay_at_shop'])
		expect(pm.paymentLoader).toBe(false)
	})
})
