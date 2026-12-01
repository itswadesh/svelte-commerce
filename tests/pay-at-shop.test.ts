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

describe('Cash on delivery while the store takes payment at the shop (D402)', () => {
	const marked = () =>
		vi.spyOn(engine.checkoutService, 'listMethods').mockResolvedValue({
			methods: [
				{ code: 'cod', name: 'Cash on delivery', delivery_only: true },
				{ code: 'pay_at_shop', name: 'Pay at the shop' }
			]
		} as never)

	it('leaves the list for a pickup and comes back for a delivery', async () => {
		marked()
		const pm = step(true)
		offerStoreMethods(pm)
		await settle()
		await settle()
		expect(codes(pm)).not.toContain('COD')
		expect(codes(pm)).toContain(PAY_AT_SHOP)
		expect(pm.SELECTED_PG_CODE).not.toBe('COD')

		pm.cartState.cart.pickup = false
		offerStoreMethods(pm)
		await settle()
		expect(codes(pm)).toContain('COD')
		expect(codes(pm)).not.toContain(PAY_AT_SHOP)
		expect(codes(pm).filter((c) => c === 'COD')).toHaveLength(1)
		vi.restoreAllMocks()
	})

	it('stays for a pickup when the engine does not mark it', async () => {
		const pm = step(true)
		offerStoreMethods(pm)
		await settle()
		await settle()
		expect(codes(pm)).toContain('COD')
	})
})
