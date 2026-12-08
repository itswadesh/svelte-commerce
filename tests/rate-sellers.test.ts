import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'

const svc = vi.hoisted(() => ({ orderSellers: vi.fn(), rateSeller: vi.fn(), sellerRatings: vi.fn() }))
vi.mock('$lib/core/services/index.js', () => ({ reviewService: svc }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))

const { default: RateSellers } = await import('$lib/components/order/rate-sellers.svelte')
const { default: SellerRatings } = await import('$lib/components/vendor/seller-ratings.svelte')

const seller = (over = {}) => ({ id: '4', slug: 'silver-house', name: 'Silver House', canRate: true, rating: null, comment: '', ...over })

beforeEach(() => {
	for (const f of Object.values(svc)) f.mockReset()
})

describe('rate the seller', () => {
	it('is not asked about on an order not yet delivered', async () => {
		const { container } = render(RateSellers, { orderNo: 'GC-1', delivered: false })
		await Promise.resolve()
		expect(svc.orderSellers).not.toHaveBeenCalled()
		expect(container.querySelector('[data-testid="rate-sellers"]')).toBeNull()
	})

	it('renders nothing when the store has seller ratings off', async () => {
		svc.orderSellers.mockResolvedValue(null)
		const { container } = render(RateSellers, { orderNo: 'GC-1', delivered: true })
		await vi.waitFor(() => expect(svc.orderSellers).toHaveBeenCalledWith('GC-1'))
		expect(container.querySelector('[data-testid="rate-sellers"]')).toBeNull()
	})

	it('asks for stars first, sends the rating once with its comment, then thanks', async () => {
		svc.orderSellers.mockResolvedValue({ delivered: true, sellers: [seller()] })
		svc.rateSeller.mockResolvedValue({ status: 'published' })
		render(RateSellers, { orderNo: 'GC-1', delivered: true })
		expect(await screen.findByRole('heading', { name: 'Rate the seller' })).toBeInTheDocument()

		await fireEvent.click(screen.getByRole('button', { name: 'Send rating' }))
		expect(screen.getByRole('alert')).toHaveTextContent('Choose from 1 to 5 stars.')
		expect(svc.rateSeller).not.toHaveBeenCalled()

		await fireEvent.click(screen.getByLabelText('4 stars, Very good'))
		await fireEvent.input(screen.getByLabelText('Anything to add? (optional)'), { target: { value: 'Well packed ' } })
		await fireEvent.click(screen.getByRole('button', { name: 'Send rating' }))
		expect(svc.rateSeller).toHaveBeenCalledWith({ orderNo: 'GC-1', vendor: 'silver-house', rating: 4, comment: 'Well packed' })
		expect(await screen.findByText('Thank you for rating Silver House.')).toBeInTheDocument()
		expect(screen.getByText('You rated 4 out of 5')).toBeInTheDocument()
		expect(screen.queryByRole('button', { name: 'Send rating' })).toBeNull()
	})

	it('shows a rating already given, and leaves out a seller that cannot be rated', async () => {
		svc.orderSellers.mockResolvedValue({
			delivered: true,
			sellers: [seller({ canRate: false, rating: 5, comment: 'Lovely' }), seller({ id: '5', slug: 'test', name: 'Test Shop', canRate: false })]
		})
		render(RateSellers, { orderNo: 'GC-1', delivered: true })
		expect(await screen.findByText('You rated 5 out of 5')).toBeInTheDocument()
		expect(screen.getByText('Lovely')).toBeInTheDocument()
		expect(screen.queryByText('Test Shop')).toBeNull()
	})

	it.each([
		[409, 'this order has already rated Silver House', 'This order has already rated Silver House.'],
		[429, 'Too many ratings', 'Too many ratings from here. Please try again in a minute.']
	])('words a %i refusal plainly', async (status, message, words) => {
		svc.orderSellers.mockResolvedValue({ delivered: true, sellers: [seller()] })
		svc.rateSeller.mockRejectedValue(Object.assign(new Error(message), { status }))
		render(RateSellers, { orderNo: 'GC-1', delivered: true })
		await fireEvent.click(await screen.findByLabelText('5 stars, Excellent'))
		await fireEvent.click(screen.getByRole('button', { name: 'Send rating' }))
		expect(await screen.findByRole('alert')).toHaveTextContent(words)
	})
})

describe("a seller's ratings on their page", () => {
	it('show the average, the count and the comments as text', async () => {
		svc.sellerRatings.mockResolvedValue({
			average: 4.333,
			count: 3,
			ratings: [
				{ id: '2', name: 'Asha', rating: 5, comment: '<b>Packed</b> with care', createdAt: '2026-12-01T00:00:00Z' },
				{ id: '1', name: 'Ravi', rating: 4, comment: '', createdAt: '2026-11-30T00:00:00Z' }
			]
		})
		const { container } = render(SellerRatings, { slug: 'silver-house' })
		expect(await screen.findByText('4.3')).toBeInTheDocument()
		expect(svc.sellerRatings).toHaveBeenCalledWith('silver-house')
		expect(screen.getByText('· 3 ratings')).toBeInTheDocument()
		expect(screen.getByText('<b>Packed</b> with care')).toBeInTheDocument()
		expect(container.querySelector('b')).toBeNull()
		expect(screen.queryByText('Ravi')).toBeNull()
	})

	it.each([
		['off (404)', null],
		['none yet', { average: 0, count: 0, ratings: [] }]
	])('render nothing when %s', async (_, answer) => {
		svc.sellerRatings.mockResolvedValue(answer)
		const { container } = render(SellerRatings, { slug: 'silver-house' })
		await vi.waitFor(() => expect(svc.sellerRatings).toHaveBeenCalled())
		await Promise.resolve()
		expect(container.querySelector('[data-testid="seller-ratings"]')).toBeNull()
	})
})
