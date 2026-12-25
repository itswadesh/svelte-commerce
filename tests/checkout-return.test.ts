import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/svelte'
import { page } from '$app/state'

// jsdom has no Web Animations; the page's sections fade in.
Element.prototype.animate ??= function () {
	const a = { onfinish: null as null | (() => void), cancel() {}, currentTime: 0, effect: null }
	queueMicrotask(() => a.onfinish?.())
	return a as unknown as Animation
}

// The connector's order read is the return page's check: in the browser that placed the order it
// asks the gateway's verify or complete route (Mollie, Tap, Tabby, Klarna and the rest) while the
// order is unpaid, by the reference its checkout answered, before answering. Here it is the engine's
// answer after that check; no gateway is reached.
const engine = vi.hoisted(() => {
	const asked: Record<string, unknown>[] = []
	const state = { paymentStatus: 'paid' }
	const order = () => ({
		id: '7',
		orderNo: 'GC-000007',
		status: 'pending',
		paymentStatus: state.paymentStatus,
		paymentMethod: 'mollie',
		currencyCode: 'EUR',
		lineItems: [],
		createdAt: '2026-12-24T10:00:00Z'
	})
	const orderService = {
		listOrdersByParent: async (args: Record<string, unknown>) => {
			asked.push(args)
			return { data: [order()] }
		}
	}
	return { asked, state, orderService }
})
vi.mock('$lib/core/services/index.js', async (real) => ({ ...(await real<object>()), orderService: engine.orderService }))
vi.mock('$lib/core/services', async (real) => ({ ...(await real<object>()), orderService: engine.orderService }))
vi.mock('$lib/core/stores/index.js', () => ({ getUserState: () => undefined, getCartState: () => undefined }))

const Success = (await import('../src/routes/(www)/checkout/success/+page.svelte')).default

afterEach(() => {
	cleanup()
	engine.asked.length = 0
})

// Where kitcommerce-core sends a hosted-page gateway's shopper back to, with what the gateway adds.
const back = (query: string) => {
	page.url = new URL(`http://localhost/checkout/success?${query}`) as typeof page.url
	page.data = { store: { currency: { code: 'EUR' } } }
}

describe('coming back from a hosted payment page', () => {
	it("reads the order by the cart in the return address, which asks the gateway, and says it is paid", async () => {
		back('cart_id=cart_1&tap_id=chg_1')
		engine.state.paymentStatus = 'paid'
		render(Success, { data: { orders: { data: [] } } })
		await waitFor(() => expect(screen.getByText('Thank you for your order')).toBeTruthy())
		expect(engine.asked[0]).toMatchObject({ cartId: 'cart_1' })
		expect(engine.asked[0].orderNo ?? null).toBeNull()
	})

	it('waits, and says so, while the gateway has not confirmed the payment', async () => {
		back('cart_id=cart_1&orderToken=tok&status=SUCCESS')
		engine.state.paymentStatus = 'pending'
		render(Success, { data: { orders: { data: [] } } })
		await waitFor(() => expect(screen.getByText("We're confirming your payment")).toBeTruthy())
		expect(engine.asked[0]).toMatchObject({ cartId: 'cart_1' })
	})

	it('says a payment that failed failed', async () => {
		back('cart_id=cart_1')
		engine.state.paymentStatus = 'failed'
		render(Success, { data: { orders: { data: [] } } })
		await waitFor(() => expect(screen.getByText("Your payment didn't go through")).toBeTruthy())
	})
})
