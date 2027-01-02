import { beforeEach, describe, expect, it, vi } from 'vitest'

// The connector's list, asked for a cart: the engine leaves out what the gateway would refuse.
const asked = vi.hoisted(() => ({ calls: [] as unknown[], answer: [] as { code: string }[] | null }))
const paymentMethodService = vi.hoisted(() => ({
	list: async (args: unknown) => {
		asked.calls.push(args)
		if (!asked.answer) throw new Error('engine down')
		return { data: asked.answer }
	}
}))
vi.mock('$lib/core/services', () => ({ paymentMethodService }))

const { keepMethodsFresh, refreshMethods } = await import('$lib/checkout/method-list')
const { checkoutMessage } = await import('$lib/checkout/engine-error')

const step = (total: number, selected = 'COD') => ({
	loadingForPaymentMethods: false,
	allPaymentMethods: [{ code: 'COD' }, { code: 'INSTAMOJO' }],
	SELECTED_PG_CODE: selected,
	cartState: { cart: { id: 'cart_1', total, shippingAddress: { countryCode: 'IN' } } as { id: string; total: number; shippingAddress: { countryCode: string } } }
})
const settle = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
	asked.calls.length = 0
	asked.answer = [{ code: 'COD' }]
})

describe('refreshMethods', () => {
	it('asks for the cart and shows what the engine still offers', async () => {
		const pm = step(5)
		await refreshMethods(pm)
		expect(asked.calls).toEqual([{ cartId: 'cart_1' }])
		expect(pm.allPaymentMethods).toEqual([{ code: 'COD' }])
		expect(pm.SELECTED_PG_CODE).toBe('COD')
	})

	it('drops a choice the engine no longer offers', async () => {
		const pm = step(5, 'INSTAMOJO')
		await refreshMethods(pm)
		expect(pm.SELECTED_PG_CODE).toBe('COD')
	})

	it('leaves the list as it was when the engine cannot be reached', async () => {
		asked.answer = null
		const pm = step(5)
		await refreshMethods(pm)
		expect(pm.allPaymentMethods).toHaveLength(2)
	})

	it('asks nothing without a cart', async () => {
		const pm = step(5)
		pm.cartState.cart = undefined as never
		await refreshMethods(pm)
		expect(asked.calls).toHaveLength(0)
	})
})

describe('keepMethodsFresh', () => {
	it('asks again only when the total or the country changes after the list is in', async () => {
		const pm = step(500)
		keepMethodsFresh(pm)
		keepMethodsFresh(pm)
		await settle()
		expect(asked.calls).toHaveLength(0)

		pm.cartState.cart.total = 5
		keepMethodsFresh(pm)
		await settle()
		expect(asked.calls).toHaveLength(1)

		pm.cartState.cart.shippingAddress.countryCode = 'US'
		keepMethodsFresh(pm)
		await settle()
		expect(asked.calls).toHaveLength(2)
	})

	it('waits while the first list is loading', async () => {
		const pm = step(500)
		pm.loadingForPaymentMethods = true
		keepMethodsFresh(pm)
		pm.cartState.cart.total = 5
		keepMethodsFresh(pm)
		await settle()
		expect(asked.calls).toHaveLength(0)
	})
})

describe('the engine\'s 422 at Pay', () => {
	it("is shown in the engine's own words, not a generic error", () => {
		const err = Object.assign(new Error('instamojo takes orders of at least 9 INR; this one is 5 INR'), { status: 422, code: 'payment_method_unavailable' })
		expect(checkoutMessage(err)).toBe('Instamojo takes orders of at least 9 INR; this one is 5 INR')
	})
})
