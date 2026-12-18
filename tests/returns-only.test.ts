import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte'
import { showsPaymentBadge } from '$lib/components/order/payment-badge'

// Returns only (GoCommerce D602): a store that takes returns and never replaces shows only
// Request a return, with no replacement choice in the form. And a cancelled order in My Orders
// shows no payment badge.

const { requestReplacement } = vi.hoisted(() => ({ requestReplacement: vi.fn() }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))
vi.mock('$lib/core/services/index.js', () => ({ orderService: { requestReplacement }, checkoutService: {} }))

import ReplacementRequest from '$lib/components/order/replacement-request.svelte'

const order = (over: Record<string, unknown> = {}) =>
	({
		orderNo: 'GC-000071',
		currencyCode: 'INR',
		lineItems: [{ id: '31', title: 'Kurta', qty: 1 }],
		replacement: {
			openUntil: '2099-01-01T00:00:00Z',
			photoRequired: false,
			replacementOnly: false,
			returnsOnly: true,
			maxPhotos: 5,
			requests: [],
			reasons: [],
			returnReasons: ['Damaged or defective', 'Does not fit'],
			exchange: { '31': [{ variantId: '8', label: 'M' }] },
			...over
		}
	}) as any

describe('returns only', () => {
	beforeEach(() => {
		requestReplacement.mockReset()
		requestReplacement.mockResolvedValue({ id: '9', kind: 'return', status: 'pending', stage: 'requested', lines: [{ lineId: '31', qty: 1, title: 'Kurta' }], photos: [], createdAt: '2026-12-18T10:00:00Z' })
	})

	it('shows only Request a return, and the form offers no replacement or exchange', async () => {
		render(ReplacementRequest, { order: order() })
		expect(screen.getByTestId('return-open')).toBeTruthy()
		expect(screen.queryByTestId('replacement-open')).toBeNull()
		expect(screen.queryByText(/replacement/i)).toBeNull()

		await fireEvent.click(screen.getByTestId('return-open'))
		expect(screen.queryByDisplayValue('replacement')).toBeNull()
		expect(screen.queryByTestId('kind-exchange')).toBeNull()
		await fireEvent.click(screen.getByLabelText('Kurta'))
		await fireEvent.change(screen.getByTestId('replacement-reason'), { target: { value: 'Does not fit' } })
		await fireEvent.submit(screen.getByTestId('replacement-reason').closest('form')!)
		await waitFor(() => expect(requestReplacement).toHaveBeenCalledOnce())
		expect(requestReplacement.mock.calls[0][0].kind).toBe('return')
	})

	it('leaves both buttons where the store also takes replacements', () => {
		render(ReplacementRequest, { order: order({ returnsOnly: false }) })
		expect(screen.getByTestId('return-open')).toBeTruthy()
		expect(screen.getByTestId('replacement-open')).toBeTruthy()
	})

	it('keeps replacement only as it was', () => {
		render(ReplacementRequest, { order: order({ returnsOnly: false, replacementOnly: true, returnReasons: [] }) })
		expect(screen.queryByTestId('return-open')).toBeNull()
		expect(screen.getByTestId('replacement-open')).toBeTruthy()
	})
})

describe('payment badge in My Orders', () => {
	it('is hidden on a cancelled order and shown on every other', () => {
		expect(showsPaymentBadge('Cancelled')).toBe(false)
		expect(showsPaymentBadge('cancelled')).toBe(false)
		expect(showsPaymentBadge('canceled')).toBe(false)
		for (const s of ['Pending', 'Processing', 'Shipped', 'Delivered', 'Returned', '', null, undefined]) expect(showsPaymentBadge(s)).toBe(true)
	})
})
