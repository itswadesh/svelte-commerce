import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'

// An exchange at another price (GoCommerce D489): the shopper pays a dearer one's difference from
// the order page, the way checkout opens a payment, and sees a cheaper one's refund.

const payExchangeDifference = vi.fn()
vi.mock('$lib/core/services/index.js', () => ({ orderService: { payExchangeDifference }, checkoutService: {} }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }) }))
vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('$app/state', () => ({ page: { data: { store: { currency: { code: 'INR' } } } } }))

const { default: ExchangeDifference } = await import('$lib/components/order/exchange-difference.svelte')
const { openPayment } = await import('$lib/checkout/place-order')

const due = { id: '7', payDifference: 200, refundDifference: null, differenceStatus: 'due', differenceDueBy: '2026-12-15T10:00:00Z' }
const text = () => screen.getByTestId('exchange-difference').textContent?.replace(/\s+/g, ' ').trim()

beforeEach(() => {
	payExchangeDifference.mockReset()
	delete (window as any).Razorpay
})

describe('ExchangeDifference', () => {
	it('asks for a due difference with its last day and a Pay button', () => {
		render(ExchangeDifference, { orderNo: 'GC-1', request: due })
		expect(text()).toMatch(/You pay .*200.* more for this exchange\. Pay by 15 Dec 2026\./)
		expect(screen.getByRole('button')).toHaveTextContent(/Pay .*200/)
	})

	it('pays through the gateway’s window, as checkout does, and says so', async () => {
		const open = vi.fn()
		let options: any
		;(window as any).Razorpay = function (o: any) {
			options = o
			return { open }
		}
		payExchangeDifference.mockResolvedValue({
			orderNo: 'GC-2',
			payment: {
				kind: 'client_action',
				provider: 'razorpay',
				clientData: { razorpay_order_id: 'order_X', key_id: 'rzp_k', amount: 20000, currency: 'INR' }
			}
		})
		render(ExchangeDifference, { orderNo: 'GC-1', request: due })
		await fireEvent.click(screen.getByTestId('exchange-pay'))
		await waitFor(() => expect(open).toHaveBeenCalled())
		expect(payExchangeDifference).toHaveBeenCalledWith(expect.objectContaining({ orderNo: 'GC-1', requestId: '7' }))
		expect(options).toMatchObject({ key: 'rzp_k', order_id: 'order_X', amount: 20000, currency: 'INR' })
		options.handler()
		await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/payment is being confirmed/))
	})

	it('shows the engine’s refusal when the payment cannot start', async () => {
		payExchangeDifference.mockRejectedValue(new Error('This exchange is no longer waiting for a payment.'))
		render(ExchangeDifference, { orderNo: 'GC-1', request: due })
		await fireEvent.click(screen.getByTestId('exchange-pay'))
		expect(await screen.findByRole('alert')).toHaveTextContent('This exchange is no longer waiting for a payment.')
		expect(screen.getByTestId('exchange-pay')).not.toBeDisabled()
	})

	it.each([
		[{ ...due, differenceStatus: 'paid' }, /You paid .*200.* more for this exchange\./],
		[{ ...due, differenceStatus: 'lapsed' }, /difference was not paid in time/],
		[
			{ id: '8', payDifference: null, refundDifference: 50, differenceStatus: 'awaiting_item' },
			/50.* will be refunded once the store has your item back\./
		],
		[{ id: '8', payDifference: null, refundDifference: 50, differenceStatus: 'refund_pending' }, /50.* will be refunded\./],
		[{ id: '8', payDifference: null, refundDifference: 50, differenceStatus: 'refunded' }, /50.* refunded\./]
	])('shows %o', (request, words) => {
		render(ExchangeDifference, { orderNo: 'GC-1', request })
		expect(text()).toMatch(words)
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('renders nothing at the same price', () => {
		render(ExchangeDifference, { orderNo: 'GC-1', request: { id: '9', payDifference: null, refundDifference: null, differenceStatus: null } })
		expect(screen.queryByTestId('exchange-difference')).toBeNull()
	})
})

describe('openPayment', () => {
	it('follows a hosted payment page', async () => {
		const assign = vi.fn()
		const real = window.location
		Object.defineProperty(window, 'location', { value: { ...real, assign }, configurable: true })
		await openPayment({ orderNo: 'GC-3', payment: { kind: 'redirect', redirectUrl: 'https://pay.example/x' } }, { description: '', paid: vi.fn() })
		expect(assign).toHaveBeenCalledWith('https://pay.example/x')
		Object.defineProperty(window, 'location', { value: real, configurable: true })
	})

	it('opens Razorpay’s window for a store with Hosted Checkout on, which answers redirect with no address', async () => {
		const open = vi.fn()
		let opts: any
		;(window as any).Razorpay = function (o: object) {
			opts = o
			return { open }
		}
		await openPayment(
			{ orderNo: 'GC-6', payment: { kind: 'redirect', provider: 'razorpay', redirectUrl: null, clientData: { razorpay_order_id: 'order_9', key_id: 'rzp_test_x', amount: '5000', currency: 'INR' } } },
			{ description: 'Exchange', paid: vi.fn() }
		)
		expect(open).toHaveBeenCalled()
		expect(opts.order_id).toBe('order_9')
		expect(opts.amount).toBe(5000)
		delete (window as any).Razorpay
	})

	it('counts nothing to pay as paid, and refuses an answer it cannot open', async () => {
		const paid = vi.fn()
		await openPayment({ orderNo: 'GC-4', payment: { kind: 'none' } }, { description: '', paid })
		expect(paid).toHaveBeenCalled()
		await expect(
			openPayment({ orderNo: 'GC-5', payment: { kind: 'client_action', provider: 'stripe', clientData: {} } }, { description: '', paid })
		).rejects.toThrow('The payment page did not open')
	})
})
