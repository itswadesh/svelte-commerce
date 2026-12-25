import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'

// jsdom has no Web Animations; the dialog's states fade, so give Svelte's transitions one that ends.
Element.prototype.animate ??= function () {
	const a = { onfinish: null as null | (() => void), cancel() {}, currentTime: 0, effect: null }
	queueMicrotask(() => a.onfinish?.())
	return a as unknown as Animation
}

// The engine's own list, which Braintree is added from, and the connector's Braintree calls. No real
// gateway is reached: the Drop-in below is a stand-in for Braintree's script.
const engine = vi.hoisted(() => {
	const calls: { name: string; args: Record<string, unknown> }[] = []
	let reference = 0
	const charge = { fail: null as null | Error }
	const checkoutService: Record<string, unknown> = {
		listMethods: async () => ({
			methods: [
				{ code: 'cod', name: 'Cash on delivery' },
				{ code: 'braintree', name: 'Braintree' }
			]
		}),
		checkout: async () => ({ orderNo: 'GC-1' }),
		checkoutBraintree: async (args: Record<string, unknown>) => {
			calls.push({ name: 'checkoutBraintree', args })
			reference += 1
			return { orderNo: 'GC-000012', reference: `bt_${reference}`, clientToken: `token_${reference}` }
		},
		chargeBraintree: async (args: Record<string, unknown>) => {
			calls.push({ name: 'chargeBraintree', args })
			if (charge.fail) throw charge.fail
			return { orderNo: 'GC-000012', paymentStatus: 'paid' }
		}
	}
	return { calls, charge, checkoutService, reset: () => ((reference = 0), (calls.length = 0), (charge.fail = null)) }
})
const toast = vi.hoisted(() => ({ error: vi.fn() }))
const goto = vi.hoisted(() => vi.fn())
vi.mock('$lib/core/services', () => ({ checkoutService: engine.checkoutService }))
vi.mock('$lib/core/services/index.js', () => ({ checkoutService: engine.checkoutService }))
vi.mock('$app/navigation', () => ({ goto }))
vi.mock('svelte-sonner', () => ({ toast }))

const { offerStoreMethods, placeOrder, cardPaid } = await import('$lib/checkout/place-order')
const { BRAINTREE, DROPIN_SRC, cardPayment, loadDropin } = await import('$lib/checkout/braintree.svelte')
const BraintreePay = (await import('$lib/components/checkout/braintree-pay.svelte')).default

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

// Braintree's Drop-in, as its script leaves it on window: create() mounts into the container.
type Fake = { created: string[]; nonce: () => Promise<{ nonce: string }>; torn: number }
function fakeDropin(): Fake {
	const fake: Fake = { created: [], nonce: async () => ({ nonce: 'fake-valid-nonce' }), torn: 0 }
	;(globalThis as Record<string, unknown>).braintree = {
		dropin: {
			create: async ({ authorization, container }: { authorization: string; container: HTMLElement }) => {
				fake.created.push(authorization)
				container.innerHTML = '<div data-braintree-dropin>card fields</div>'
				return { requestPaymentMethod: () => fake.nonce(), teardown: async () => void (fake.torn += 1) }
			}
		}
	}
	return fake
}

beforeEach(() => engine.reset())
afterEach(() => {
	cleanup()
	delete (globalThis as Record<string, unknown>).braintree
	cardPayment.session = null
	goto.mockReset()
	toast.error.mockReset()
	document.head.querySelectorAll('script').forEach((s) => s.remove())
})

describe('Braintree at checkout', () => {
	it('is offered from the engine list, under a code the live quote can ask the engine for', async () => {
		const pm = step()
		offerStoreMethods(pm)
		await settle()
		const braintree = pm.allPaymentMethods.find((m) => m.code === BRAINTREE)
		expect(braintree?.engineCode).toBe('braintree')
		expect(BRAINTREE.toLowerCase()).toBe(braintree?.engineCode)
	})

	it('is not offered by a connector that cannot charge it', async () => {
		const saved = engine.checkoutService.chargeBraintree
		delete engine.checkoutService.chargeBraintree
		try {
			const pm = step()
			offerStoreMethods(pm)
			await settle()
			expect(pm.allPaymentMethods.some((m) => m.code === BRAINTREE)).toBe(false)
		} finally {
			engine.checkoutService.chargeBraintree = saved
		}
	})

	it("places the order and opens the card form, loading Braintree's script only then", async () => {
		const pm = step()
		offerStoreMethods(pm)
		await settle()
		expect(document.querySelector(`script[src="${DROPIN_SRC}"]`)).toBeNull()
		pm.SELECTED_PG_CODE = BRAINTREE
		await placeOrder(pm, quote)
		expect(engine.calls).toEqual([{ name: 'checkoutBraintree', args: { cartId: 'cart_1' } }])
		expect(cardPayment.session).toEqual({ orderNo: 'GC-000012', reference: 'bt_1', clientToken: 'token_1', cartId: 'cart_1' })
		expect(pm.paymentLoader).toBe(false)
		expect(pm.placeOrder).not.toHaveBeenCalled()
	})

	it('a checkout that fails says so and opens nothing', async () => {
		const saved = engine.checkoutService.checkoutBraintree
		engine.checkoutService.checkoutBraintree = async () => {
			throw new Error('braintree charges in the account’s USD and the order is in INR')
		}
		try {
			const pm = step()
			pm.SELECTED_PG_CODE = BRAINTREE
			await placeOrder(pm, quote)
			expect(cardPayment.session).toBeNull()
			expect(toast.error).toHaveBeenCalledWith('braintree charges in the account’s USD and the order is in INR')
		} finally {
			engine.checkoutService.checkoutBraintree = saved
		}
	})

	it('loads the Drop-in script once, however often it is asked for', async () => {
		const first = loadDropin()
		const second = loadDropin()
		const scripts = document.head.querySelectorAll(`script[src="${DROPIN_SRC}"]`)
		expect(scripts).toHaveLength(1)
		fakeDropin()
		scripts[0].dispatchEvent(new Event('load'))
		await expect(first).resolves.toBeTruthy()
		await expect(second).resolves.toBeTruthy()
	})
})

describe('the card form', () => {
	const session = { orderNo: 'GC-000012', reference: 'bt_1', clientToken: 'token_1', cartId: 'cart_1' }

	it('charges the nonce through the engine and hands on the order', async () => {
		const fake = fakeDropin()
		const onpaid = vi.fn()
		render(BraintreePay, { session, onpaid, onclose: vi.fn() })
		expect(screen.getByRole('dialog', { name: 'Pay by card' })).toBeTruthy()
		const pay = screen.getByRole('button', { name: /Pay now/ }) as HTMLButtonElement
		await waitFor(() => expect(pay.disabled).toBe(false))
		expect(fake.created).toEqual(['token_1'])
		await fireEvent.click(pay)
		await waitFor(() => expect(onpaid).toHaveBeenCalledWith('GC-000012'))
		expect(engine.calls).toEqual([{ name: 'chargeBraintree', args: { reference: 'bt_1', nonce: 'fake-valid-nonce' } }])
		expect(screen.getByText(/Payment received/)).toBeTruthy()
	})

	it('sends nothing while the card details are incomplete', async () => {
		const fake = fakeDropin()
		fake.nonce = async () => {
			throw new Error('No payment method is available.')
		}
		render(BraintreePay, { session, onpaid: vi.fn(), onclose: vi.fn() })
		const pay = screen.getByRole('button', { name: /Pay now/ }) as HTMLButtonElement
		await waitFor(() => expect(pay.disabled).toBe(false))
		await fireEvent.click(pay)
		await waitFor(() => expect(screen.getByText('Check the card details above.')).toBeTruthy())
		expect(engine.calls).toEqual([])
	})

	it("after a declined card, says Braintree's reason and tries again on a new attempt", async () => {
		const fake = fakeDropin()
		engine.charge.fail = new Error('Braintree did not take the payment: Processor Declined')
		const onpaid = vi.fn()
		render(BraintreePay, { session: { ...session, reference: 'bt_0', clientToken: 'token_0' }, onpaid, onclose: vi.fn() })
		let pay = screen.getByRole('button', { name: /Pay now/ }) as HTMLButtonElement
		await waitFor(() => expect(pay.disabled).toBe(false))
		await fireEvent.click(pay)
		await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Processor Declined'))
		expect(onpaid).not.toHaveBeenCalled()
		expect(engine.calls[0]).toEqual({ name: 'chargeBraintree', args: { reference: 'bt_0', nonce: 'fake-valid-nonce' } })

		engine.charge.fail = null
		await fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
		pay = (await screen.findByRole('button', { name: /Pay now/ })) as HTMLButtonElement
		await waitFor(() => expect(pay.disabled).toBe(false))
		// The declined attempt is spent, so the engine is asked for a new one on the same order.
		expect(engine.calls.map((c) => c.name)).toEqual(['chargeBraintree', 'checkoutBraintree'])
		expect(fake.created).toEqual(['token_0', 'token_1'])
		await fireEvent.click(pay)
		await waitFor(() => expect(onpaid).toHaveBeenCalledWith('GC-000012'))
		expect(engine.calls.at(-1)).toEqual({ name: 'chargeBraintree', args: { reference: 'bt_1', nonce: 'fake-valid-nonce' } })
	})

	it('closes on Escape, leaving the order unpaid, and the way on is the success page', async () => {
		fakeDropin()
		const onclose = vi.fn()
		render(BraintreePay, { session, onpaid: vi.fn(), onclose })
		await fireEvent.keyDown(window, { key: 'Escape' })
		expect(onclose).toHaveBeenCalledOnce()

		cardPayment.session = session
		await cardPaid('GC-000012', 'cart_1')
		expect(cardPayment.session).toBeNull()
		expect(goto).toHaveBeenCalledWith('/checkout/success?order_no=GC-000012&cart_id=cart_1')
	})

	it('says when the card form cannot load, and loads it again on asking', async () => {
		const realCreate = vi.fn()
		;(globalThis as Record<string, unknown>).braintree = {
			dropin: {
				create: async () => {
					realCreate()
					throw new Error('The card form did not load.')
				}
			}
		}
		render(BraintreePay, { session, onpaid: vi.fn(), onclose: vi.fn() })
		await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('did not load'))
		const fake = fakeDropin()
		await fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
		await waitFor(() => expect(fake.created).toEqual(['token_1']))
		expect(engine.calls).toEqual([])
	})
})
