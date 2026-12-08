import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'

// The coupon an order earned for the next one (GoCommerce D492): shown on the thank-you and order
// pages only while it can still be used, with a copy button.

vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }) }))

const { default: NextOrderCoupon } = await import('$lib/components/order/next-order-coupon.svelte')

const percent = { code: 'THANKS-K7Q2', percent: 10, amount: null, minOrder: 500, expiresAt: '2027-01-07T00:00:00Z', used: false, active: true }

describe('NextOrderCoupon', () => {
	it('shows a percent coupon with its minimum order and last day', () => {
		render(NextOrderCoupon, { coupon: percent, currencyCode: 'INR' })
		expect(screen.getByRole('heading')).toHaveTextContent('10% off your next order')
		expect(screen.getByText('THANKS-K7Q2')).toBeInTheDocument()
		const terms = screen.getByTestId('next-order-coupon').textContent ?? ''
		expect(terms).toMatch(/On orders of .*500.* or more\./)
		expect(terms).toContain('Use it by 7 Jan 2027.')
	})

	it('shows a fixed amount off with no terms line when there are none', () => {
		render(NextOrderCoupon, { coupon: { ...percent, percent: null, amount: 100, minOrder: null, expiresAt: null }, currencyCode: 'INR' })
		expect(screen.getByRole('heading').textContent).toMatch(/100.* off your next order/)
		expect(screen.queryByText(/On orders of|Use it by/)).toBeNull()
	})

	it('copies the code and says so', async () => {
		const writeText = vi.fn(async () => {})
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
		render(NextOrderCoupon, { coupon: percent, currencyCode: 'INR' })
		await fireEvent.click(screen.getByRole('button', { name: 'Copy coupon code THANKS-K7Q2' }))
		expect(writeText).toHaveBeenCalledWith('THANKS-K7Q2')
		await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Code copied'))
		expect(screen.getByRole('button')).toHaveTextContent('Copied')
	})

	it.each([
		['none earned', null],
		['already used', { ...percent, used: true }],
		['taken back by a cancel', { ...percent, active: false }]
	])('renders nothing when %s', (_, coupon) => {
		const { container } = render(NextOrderCoupon, { coupon, currencyCode: 'INR' })
		expect(container.querySelector('[data-testid="next-order-coupon"]')).toBeNull()
	})
})
