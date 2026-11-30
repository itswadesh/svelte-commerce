import { describe, expect, it } from 'vitest'
import { isSale, orderOutcome, OUTCOME_COPY, WHATSAPP_ELSEWHERE_COPY } from '$lib/checkout/order-outcome'

describe('orderOutcome', () => {
	it.each([
		['Razorpay, webhook landed', { paymentStatus: 'Paid', paymentMethod: 'RAZORPAY' }, 'paid'],
		['Razorpay, waiting for its webhook', { paymentStatus: 'Pending', paymentMethod: 'RAZORPAY' }, 'confirming'],
		['redirect gateway, waiting for its webhook', { paymentStatus: 'Pending', paymentMethod: 'PAYPAL' }, 'confirming'],
		['Cashfree, waiting for its webhook', { paymentStatus: 'Pending', paymentMethod: 'CASHFREE' }, 'confirming'],
		['Cashfree, attempt failed', { paymentStatus: 'Failed', paymentMethod: 'CASHFREE' }, 'failed'],
		['cash on delivery, unpaid until the doorstep', { paymentStatus: 'Pending', paymentMethod: 'COD' }, 'pay-on-delivery'],
		['paid at the shop on collection, unpaid until then', { paymentStatus: 'pending', paymentMethod: 'PAY_AT_SHOP', status: 'confirmed' }, 'pay-at-shop'],
		['cash on delivery, paid', { paymentStatus: 'Paid', paymentMethod: 'COD' }, 'paid'],
		['an order sent on WhatsApp, settled in the chat', { paymentStatus: 'Pending', paymentMethod: 'WHATSAPP' }, 'whatsapp'],
		['an order sent on WhatsApp, marked paid', { paymentStatus: 'Paid', paymentMethod: 'WHATSAPP' }, 'paid'],
		['an order sent on WhatsApp, cancelled unpaid', { paymentStatus: 'Pending', paymentMethod: 'WHATSAPP', status: 'cancelled' }, 'failed'],
		['an order paid by UPI, not yet confirmed', { paymentStatus: 'Pending', paymentMethod: 'UPI' }, 'upi'],
		['an order paid by UPI, marked paid', { paymentStatus: 'Paid', paymentMethod: 'UPI' }, 'paid'],
		['an order paid by UPI, cancelled unpaid', { paymentStatus: 'Pending', paymentMethod: 'UPI', status: 'cancelled' }, 'failed'],
		['part-paid cash on delivery, advance in and cash still due', { paymentStatus: 'Pending', paymentMethod: 'COD_PARTIAL', partialCod: { advancePaid: true } }, 'part-paid'],
		['part-paid cash on delivery, waiting for the advance', { paymentStatus: 'Pending', paymentMethod: 'COD_PARTIAL', partialCod: { advancePaid: false } }, 'confirming'],
		['part-paid cash on delivery, cash collected', { paymentStatus: 'Paid', paymentMethod: 'COD_PARTIAL', partialCod: { advancePaid: true } }, 'paid'],
		['unpaid and cancelled', { paymentStatus: 'Pending', paymentMethod: 'CASHFREE', status: 'cancelled' }, 'failed'],
		['a backend reporting no payment state', { paymentMethod: 'STRIPE' }, 'received'],
		['a payment state this page has never seen', { paymentStatus: 'refunded', paymentMethod: 'RAZORPAY' }, 'received'],
		['no order', null, 'unknown']
	])('%s', (_name, order, want) => {
		expect(orderOutcome(order)).toBe(want)
	})
})

describe('what the page may claim', () => {
	const unpaid = ['confirming', 'failed', 'unknown'] as const

	it.each(unpaid)('%s thanks nobody and claims no payment', (outcome) => {
		const { heading, body, title } = OUTCOME_COPY[outcome]
		expect(`${heading} ${body}`).not.toMatch(/thank/i)
		expect(`${heading} ${body}`).not.toMatch(/went through/i)
		expect(title).not.toMatch(/confirmed/i)
		expect(isSale(outcome)).toBe(false)
	})

	it('only a settled payment says it went through', () => {
		const claims = Object.entries(OUTCOME_COPY).filter(([, c]) => /payment went through/i.test(c.body))
		expect(claims.map(([k]) => k)).toEqual(['paid'])
	})

	it('only a sale is counted as a purchase', () => {
		expect(isSale('paid')).toBe(true)
		expect(isSale('pay-on-delivery')).toBe(true)
		expect(isSale('pay-at-shop')).toBe(true)
		expect(isSale('whatsapp')).toBe(true)
		expect(isSale('upi')).toBe(true)
		expect(isSale('received')).toBe(true)
	})

	it('a WhatsApp order claims no payment, wherever it is opened', () => {
		for (const { heading, body } of [OUTCOME_COPY.whatsapp, WHATSAPP_ELSEWHERE_COPY]) {
			expect(`${heading} ${body}`).not.toMatch(/went through|you pay when it's delivered/i)
			expect(body).toMatch(/WhatsApp/)
		}
	})
})
