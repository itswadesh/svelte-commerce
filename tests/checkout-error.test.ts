import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import { BaseService, GoCommerceError } from '@misiki/gocommerce-connector'
import { checkoutMessage, explainCheckoutErrors, MESSAGES, PROVIDER_REFUSED } from '$lib/checkout/engine-error'
import { checkoutProblem, clearCheckoutProblem, reportCheckoutProblem } from '$lib/checkout/problem.svelte'
import CheckoutProblem from '$lib/components/checkout/checkout-problem.svelte'

// jsdom has no Web Animations; the notice's intro needs one to run.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
Element.prototype.animate ??= (() => ({ finished: Promise.resolve(), cancel() {}, onfinish: null })) as any

// A live store whose Cashfree keys were rejected answered POST /api/checkout/cashfree with a 502
// payment_provider_refused, and the shopper read "The commerce engine answered 502". The errors
// below are made the way the connector makes them: its own unwrap, given the engine's answer.
async function engineAnswer(status: number, body: string, type = 'application/json'): Promise<unknown> {
	const unwrap = (BaseService.prototype as unknown as { unwrap: (r: Response) => Promise<unknown> }).unwrap
	return unwrap.call({}, new Response(body, { status, headers: { 'content-type': type } })).then(
		() => null,
		(err: unknown) => err
	)
}

// The engine's envelope for a refused gateway: 5xx messages are always replaced (D86), 72 bytes.
const REFUSED_BODY = '{"error":{"code":"payment_provider_refused","message":"internal error"}}'

describe('checkoutMessage', () => {
	it('hides a local error that never came from the engine', () => {
		expect(checkoutMessage(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(MESSAGES.generic)
	})

	it('names a refused payment method from its 502 envelope', async () => {
		expect(REFUSED_BODY.length).toBe(72)
		const err = await engineAnswer(502, REFUSED_BODY)
		expect(err).toBeInstanceOf(GoCommerceError)
		expect((err as GoCommerceError).code).toBe(PROVIDER_REFUSED)
		expect(checkoutMessage(err)).toBe(MESSAGES.refused)
	})

	it('names it whatever the status, and never shows the gateway or its keys', async () => {
		const err = await engineAnswer(
			400,
			'{"error":{"code":"payment_provider_refused","message":"cashfree: 401 authentication failed for x-client-id CF123"}}'
		)
		expect(checkoutMessage(err)).toBe(MESSAGES.refused)
	})

	it('keeps the generic sentence for a proxy 502 with an HTML page', async () => {
		const err = await engineAnswer(502, '<html><body><h1>502 Bad Gateway</h1></body></html>', 'text/html')
		expect((err as Error).message).toMatch(/not JSON/)
		expect(checkoutMessage(err)).toBe(MESSAGES.generic)
	})

	it('keeps the generic sentence for a 502 with no body', async () => {
		const err = await engineAnswer(502, '')
		expect((err as Error).message).toBe('The commerce engine answered 502.')
		expect(checkoutMessage(err)).toBe(MESSAGES.generic)
	})

	it('says the shop could not be reached on a network failure, without its address', () => {
		expect(checkoutMessage(new GoCommerceError('Could not reach the commerce engine at https://engine.example: Failed to fetch', 0))).toBe(
			MESSAGES.offline
		)
		expect(checkoutMessage(new TypeError('Failed to fetch'))).toBe(MESSAGES.offline)
	})

	it("uses the engine's own sentence for another code", async () => {
		expect(checkoutMessage(await engineAnswer(409, '{"error":{"code":"out_of_stock","message":"only 2 of Mug left"}}'))).toBe('Only 2 of Mug left')
		expect(
			checkoutMessage(
				await engineAnswer(403, '{"error":{"code":"cod_unavailable","message":"Cash on delivery is not available for this PIN code."}}')
			)
		).toBe('Cash on delivery is not available for this PIN code.')
	})

	it('falls back for another 5xx code, whose message the engine hides', async () => {
		expect(checkoutMessage(await engineAnswer(500, '{"error":{"code":"internal_error","message":"internal error"}}'))).toBe(MESSAGES.generic)
		expect(checkoutMessage(await engineAnswer(503, '{"error":{"code":"unavailable","message":"database is down"}}'))).toBe(MESSAGES.generic)
	})

	it("keeps the connector's own sentences and anything with no message", () => {
		expect(checkoutMessage(new GoCommerceError('Add a phone number to pay with Cashfree.', 400))).toBe('Add a phone number to pay with Cashfree.')
		expect(checkoutMessage(new GoCommerceError('The payment page did not open. Please try again.', 502))).toBe(
			'The payment page did not open. Please try again.'
		)
		expect(checkoutMessage(undefined)).toBe(MESSAGES.generic)
		expect(checkoutMessage({})).toBe(MESSAGES.generic)
	})
})

describe('explainCheckoutErrors', () => {
	beforeEach(clearCheckoutProblem)

	function service(fail: () => Promise<unknown>) {
		class Checkout {
			async checkoutCashfree() {
				return this.place()
			}
			async place() {
				return fail()
			}
			async listMethods() {
				return fail()
			}
		}
		explainCheckoutErrors(Checkout.prototype as unknown as Record<string, unknown>, reportCheckoutProblem, clearCheckoutProblem)
		return new Checkout()
	}

	it("throws the shopper's sentence, keeps the error's code and status, and reports it", async () => {
		const original = await engineAnswer(502, REFUSED_BODY)
		const svc = service(() => Promise.reject(original))
		const err = await svc.checkoutCashfree().catch((e: unknown) => e)
		expect(err).toBe(original)
		expect(err).toMatchObject({ message: MESSAGES.refused, code: PROVIDER_REFUSED, status: 502 })
		expect(checkoutProblem).toEqual({ message: MESSAGES.refused, code: PROVIDER_REFUSED })
	})

	it('clears the notice when the next attempt starts, and leaves other methods alone', async () => {
		reportCheckoutProblem({ message: 'old', code: 'x' })
		let ok = true
		const svc = service(() => (ok ? Promise.resolve({ order_no: 'A1' }) : Promise.reject(new Error('internal error'))))
		await expect(svc.checkoutCashfree()).resolves.toEqual({ order_no: 'A1' })
		expect(checkoutProblem.message).toBe('')
		ok = false
		await expect(svc.listMethods()).rejects.toThrow('internal error')
		expect(checkoutProblem.message).toBe('')
	})
})

describe('the checkout notice', () => {
	beforeEach(clearCheckoutProblem)

	it('shows nothing until an attempt fails, then announces the sentence', async () => {
		render(CheckoutProblem)
		expect(screen.queryByRole('alert')).toBeNull()
		reportCheckoutProblem({ message: MESSAGES.refused, code: PROVIDER_REFUSED })
		await tick()
		const alert = screen.getByRole('alert')
		expect(alert).toHaveTextContent(MESSAGES.refused)
		expect(alert).toHaveAttribute('data-code', PROVIDER_REFUSED)
		clearCheckoutProblem()
		await tick()
		// No out: transition, so it goes at once.
		expect(screen.queryByRole('alert')).toBeNull()
	})
})
