import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte'

// Return requests from My Orders (GoCommerce D594): a Request a return button on a delivered order,
// a reason from the store's list or the engine's defaults, an optional note, and a tracker that
// follows the return to the refund.

const { requestReplacement } = vi.hoisted(() => ({ requestReplacement: vi.fn() }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))
vi.mock('$lib/core/services/index.js', () => ({ orderService: { requestReplacement }, checkoutService: {} }))

import ReplacementRequest from '$lib/components/order/replacement-request.svelte'

const request = (over: Record<string, unknown> = {}) => ({
	id: '9',
	kind: 'return',
	status: 'pending',
	stage: 'requested',
	policyReason: 'Does not fit',
	lines: [{ lineId: '31', qty: 1, title: 'Kurta' }],
	description: '',
	photos: [],
	rejectReason: null,
	replacementOrderNo: null,
	pickupStatus: null,
	createdAt: '2026-12-10T10:00:00Z',
	...over
})

const order = (over: Record<string, unknown> = {}, requests: unknown[] = []) =>
	({
		orderNo: 'GC-000070',
		currencyCode: 'INR',
		lineItems: [{ id: '31', title: 'Kurta', qty: 1 }],
		replacement: {
			openUntil: '2099-01-01T00:00:00Z',
			photoRequired: false,
			replacementOnly: false,
			maxPhotos: 5,
			requests,
			reasons: [],
			returnReasons: ['Damaged or defective', 'Does not fit'],
			...over
		}
	}) as any

describe('return requests', () => {
	beforeEach(() => {
		requestReplacement.mockReset()
		requestReplacement.mockResolvedValue(request())
	})

	it('asks for a return with a reason and no note, and shows it as requested', async () => {
		render(ReplacementRequest, { order: order() })
		await fireEvent.click(screen.getByTestId('return-open'))
		expect((screen.getByDisplayValue('return') as HTMLInputElement).checked).toBe(true)
		await fireEvent.click(screen.getByLabelText('Kurta'))
		const form = screen.getByTestId('replacement-reason').closest('form')!
		await fireEvent.submit(form)
		expect(await screen.findByText('Choose a reason.')).toBeTruthy()
		expect(requestReplacement).not.toHaveBeenCalled()

		await fireEvent.change(screen.getByTestId('replacement-reason'), { target: { value: 'Does not fit' } })
		expect(screen.getByLabelText('Anything else? (optional)')).toBeTruthy()
		await fireEvent.submit(form)
		await waitFor(() => expect(requestReplacement).toHaveBeenCalledOnce())
		const sent = requestReplacement.mock.calls[0][0]
		expect(sent.kind).toBe('return')
		expect(sent.policyReason).toBe('Does not fit')
		expect(sent.description).toBe('')
		const tracker = await screen.findByTestId('return-progress')
		expect(tracker.querySelector('[aria-current="step"]')?.textContent).toContain('Requested')
	})

	it('follows a return to the refund', () => {
		render(ReplacementRequest, {
			order: order({ openUntil: null }, [
				request({ status: 'approved', stage: 'refunded', returned: true, returnedAt: '2026-12-12T10:00:00Z', returnRefunded: 1499 })
			])
		})
		const tracker = screen.getByTestId('return-progress')
		expect(tracker.querySelector('[aria-current="step"]')?.textContent).toContain('Refunded')
		expect(tracker.querySelectorAll('[data-done]').length).toBe(4)
		expect(screen.getByText(/1,499/)).toBeTruthy()
	})

	it('shows a return turned down, with what the store said', () => {
		render(ReplacementRequest, {
			order: order({ openUntil: null }, [request({ status: 'rejected', stage: 'rejected', rejectReason: 'Worn items cannot come back.' })])
		})
		expect(screen.getByTestId('return-progress').querySelector('[aria-current="step"]')?.textContent).toContain('Not approved')
		expect(screen.getByText('The store said: Worn items cannot come back.')).toBeTruthy()
	})

	it('reads the stage from an older connector that sends none', () => {
		render(ReplacementRequest, {
			order: order({ openUntil: null }, [request({ status: 'approved', stage: undefined, returned: true })])
		})
		expect(screen.getByTestId('return-progress').querySelector('[aria-current="step"]')?.textContent).toContain('Received')
	})

	it('offers no return in a store that takes replacements only', () => {
		render(ReplacementRequest, { order: order({ replacementOnly: true, returnReasons: [] }) })
		expect(screen.queryByTestId('return-open')).toBeNull()
		expect(screen.getByTestId('replacement-open')).toBeTruthy()
	})
})
