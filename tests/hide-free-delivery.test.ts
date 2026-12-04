import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/svelte'
import { page } from '$app/state'

// GoCommerce D418: a store may hide the free-delivery messages at checkout. Free delivery still
// applies; only the banner and a zero Shipping line go, and a delivery charge always shows.

const svc = vi.hoisted(() => ({ cartService: {} as Record<string, unknown> }))
vi.mock('$lib/core/services', () => svc)
vi.mock('$lib/core/utils', () => ({
	formatPrice: (n: number) => `₹${n}`,
	cn: (...classes: unknown[]) => classes.filter(Boolean).join(' ')
}))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))

const { default: PriceSummary } = await import('$lib/components/checkout/price-summary.svelte')
const { default: FreeDeliveryBar } = await import('$lib/components/cart/free-delivery-bar.svelte')

const hide = (on: boolean) => {
	page.data = { store: { plugins: { hideFreeDelivery: { active: on } } } }
}
afterEach(() => {
	page.data = {}
})

const figures = (shipping: number, more: Record<string, unknown> = {}) => ({
	subtotal: 1000,
	shipping,
	total: 1000 + shipping,
	currencyCode: 'INR',
	shippingResolved: true,
	...more
})

describe('the Shipping line with free-delivery messages hidden', () => {
	it('says Free when the store has not switched it on', () => {
		hide(false)
		render(PriceSummary, figures(0))
		expect(screen.getByText('Shipping')).toBeInTheDocument()
		expect(screen.getByText('Free')).toBeInTheDocument()
	})

	it('is left out when delivery costs nothing', () => {
		hide(true)
		render(PriceSummary, figures(0))
		expect(screen.queryByText('Shipping')).toBeNull()
		expect(screen.queryByText('Free')).toBeNull()
		expect(screen.getByText('Subtotal')).toBeInTheDocument()
	})

	it('always shows a delivery charge', () => {
		hide(true)
		render(PriceSummary, figures(49))
		expect(screen.getByText('Shipping').nextElementSibling).toHaveTextContent('₹49')
	})

	it('is left out before an address for a bag that already has free delivery, and asks for one otherwise', () => {
		hide(true)
		const { unmount } = render(PriceSummary, figures(0, { shippingResolved: false, freeDelivery: true }))
		expect(screen.queryByText('Shipping')).toBeNull()
		unmount()
		render(PriceSummary, figures(0, { shippingResolved: false, freeDelivery: false }))
		expect(screen.getByText('Shipping').nextElementSibling).toHaveTextContent('Address required')
	})
})

describe('the free-delivery banner', () => {
	const qualifying = async () => ({ qualifies: true, threshold: 500, remaining: 0, subtotal: 1000 })

	it('shows, and draws nothing when quiet', async () => {
		svc.cartService = { getFreeShipping: qualifying }
		const { unmount } = render(FreeDeliveryBar, { subtotal: 1000 })
		await waitFor(() => expect(screen.getByTestId('free-delivery-bar')).toHaveTextContent('FREE delivery on this order'))
		unmount()
		render(FreeDeliveryBar, { subtotal: 1000, quiet: true })
		await new Promise((r) => setTimeout(r, 20))
		expect(screen.queryByTestId('free-delivery-bar')).toBeNull()
	})
})
