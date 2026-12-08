import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte'

// The store's return reasons (GoCommerce D501): offered when the store lists any, required, and sent
// with the request; not asked for when it lists none.

const { requestReplacement } = vi.hoisted(() => ({ requestReplacement: vi.fn() }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))
vi.mock('$lib/core/services/index.js', () => ({ orderService: { requestReplacement }, checkoutService: {} }))

import ReplacementRequest from '$lib/components/order/replacement-request.svelte'

const order = (reasons?: string[]) =>
	({
		orderNo: 'GC-000070',
		lineItems: [{ id: '31', title: 'Lamp', qty: 1 }],
		replacement: { openUntil: '2099-01-01T00:00:00Z', photoRequired: false, replacementOnly: true, maxPhotos: 5, requests: [], reasons }
	}) as any

describe('replacement request reasons', () => {
	beforeEach(() => {
		requestReplacement.mockReset()
		requestReplacement.mockResolvedValue({
			id: '9',
			kind: 'replacement',
			status: 'pending',
			policyReason: 'Damaged',
			lines: [{ lineId: '31', qty: 1, title: 'Lamp' }],
			description: 'Cracked',
			photos: [],
			createdAt: ''
		})
	})

	it('asks for one of the store reasons and sends it', async () => {
		render(ReplacementRequest, { order: order(['Damaged', 'Wrong item']) })
		await fireEvent.click(screen.getByTestId('replacement-open'))
		await fireEvent.click(screen.getByLabelText('Lamp'))
		await fireEvent.input(screen.getByLabelText('What is wrong with it?'), { target: { value: 'Cracked' } })
		await fireEvent.submit(screen.getByTestId('replacement-reason').closest('form')!)
		expect(await screen.findByText('Choose a reason.')).toBeTruthy()
		expect(requestReplacement).not.toHaveBeenCalled()

		await fireEvent.change(screen.getByTestId('replacement-reason'), { target: { value: 'Damaged' } })
		await fireEvent.submit(screen.getByTestId('replacement-reason').closest('form')!)
		await waitFor(() => expect(requestReplacement).toHaveBeenCalledOnce())
		expect(requestReplacement.mock.calls[0][0].policyReason).toBe('Damaged')
		expect(await screen.findByText('Damaged')).toBeTruthy()
	})

	it('asks no reason when the store lists none', async () => {
		render(ReplacementRequest, { order: order() })
		await fireEvent.click(screen.getByTestId('replacement-open'))
		expect(screen.queryByTestId('replacement-reason')).toBeNull()
		await fireEvent.click(screen.getByLabelText('Lamp'))
		await fireEvent.input(screen.getByLabelText('What is wrong with it?'), { target: { value: 'Cracked' } })
		await fireEvent.submit(screen.getByLabelText('What is wrong with it?').closest('form')!)
		await waitFor(() => expect(requestReplacement).toHaveBeenCalledOnce())
		expect(requestReplacement.mock.calls[0][0].policyReason).toBeUndefined()
	})
})
