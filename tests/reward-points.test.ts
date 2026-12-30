import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'

// Reward points (GoCommerce D454): the balance, what is on its way, expiry and history in the
// account; a tick to spend them at checkout; and what they paid, as the engine quoted it.

const rewardPoints = vi.fn()
const updateCart2 = vi.fn()
const getQuote = vi.fn()
const cartState: { cart: any; hasLoaded?: Promise<void> } = { cart: { id: 'cart_1' } }
const userState: { user: any } = { user: { id: 'u1' } }
const store: any = { currency: { code: 'INR' }, plugins: { rewardPoints: { active: true } } }
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => cartState, getUserState: () => userState }))
vi.mock('$lib/core/services/index.js', () => ({
	userService: { rewardPoints },
	cartService: { updateCart2 },
	checkoutService: { getQuote }
}))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }), fly: () => ({ duration: 0 }) }))
vi.mock('$app/state', () => ({ page: { data: { store } } }))
vi.mock('$lib/core/utils', () => ({ formatPrice: (n: number) => `₹${n}`, cn: (...c: unknown[]) => c.filter(Boolean).join(' ') }))

const { default: RewardPoints } = await import('$lib/components/account/reward-points.svelte')
const { default: PointsChoice } = await import('$lib/components/checkout/points-choice.svelte')
const { default: PriceSummary } = await import('$lib/components/checkout/price-summary.svelte')
const { checkoutFigures, coveredBy, coveredByGiftCard } = await import('$lib/utils/price')
const { entryLabel, pointsShown, pointsSpendable, signedPoints, pointsCount } = await import('$lib/utils/reward-points')

const entries = [
	{ id: '3', kind: 'earn', points: 45, pending: true, reason: '', orderNo: 'GC-14', createdAt: '2026-12-20T10:00:00Z' },
	{ id: '2', kind: 'redeem', points: -100, pending: false, reason: '', orderNo: 'GC-12', createdAt: '2026-12-05T10:00:00Z' },
	{ id: '1', kind: 'adjust', points: 350, pending: false, reason: 'Welcome gift', orderNo: null, createdAt: '2026-12-01T10:00:00Z' }
]
const acct = (over: Record<string, unknown> = {}) => ({
	on: true,
	balance: 250,
	pending: 45,
	value: 25,
	currency: 'INR',
	expiresAt: '2027-06-01T00:00:00Z',
	total: 3,
	entries,
	...over
})

beforeEach(() => {
	rewardPoints.mockReset()
	updateCart2.mockReset()
	getQuote.mockReset()
	cartState.cart = { id: 'cart_1' }
	delete cartState.hasLoaded
	userState.user = { id: 'u1' }
	store.plugins = { rewardPoints: { active: true } }
})

describe('the words for points', () => {
	it('labels each change, preferring the store’s own reason', () => {
		expect(entryLabel({ kind: 'earn', pending: true, reason: '' })).toBe('On the way: earned on an order')
		expect(entryLabel({ kind: 'earn', pending: false, reason: '' })).toBe('Earned on an order')
		expect(entryLabel({ kind: 'clawback', pending: false, reason: '' })).toBe('Taken back after a refund or return')
		expect(entryLabel({ kind: 'expire', pending: false, reason: '' })).toBe('Expired')
		expect(entryLabel({ kind: 'adjust', pending: false, reason: ' Welcome gift ' })).toBe('Welcome gift')
		expect(entryLabel({ kind: 'something-new', pending: false, reason: '' })).toBe('Points')
	})

	it('signs and counts in the store’s grouping', () => {
		expect(signedPoints(120000)).toBe('+1,20,000')
		expect(signedPoints(-45)).toBe('−45')
		expect(pointsCount(1)).toBe('1 point')
		expect(pointsCount(250)).toBe('250 points')
	})

	it('shows only while the store has points on, and offers them only with a value', () => {
		expect(pointsShown(acct({ on: false }))).toBe(false)
		expect(pointsShown(acct({ balance: 0, pending: 0, entries: [] }))).toBe(false)
		expect(pointsShown(acct({ balance: 0, pending: 45, entries: [] }))).toBe(true)
		expect(pointsSpendable(acct())).toBe(true)
		expect(pointsSpendable(acct({ value: null }))).toBe(false)
		expect(pointsSpendable(acct({ balance: 0 }))).toBe(false)
		expect(pointsSpendable(acct({ on: false }))).toBe(false)
	})
})

describe('points in the account', () => {
	it('shows the balance, its value, what is on the way, the expiry and the history', async () => {
		rewardPoints.mockResolvedValue(acct())
		render(RewardPoints)
		expect(await screen.findByTestId('points-balance')).toHaveTextContent('250 points')
		expect(rewardPoints).toHaveBeenCalledWith({ limit: 3, offset: 0 })
		expect(screen.getByTestId('points-value')).toHaveTextContent('Worth ₹25')
		expect(screen.getByTestId('points-pending')).toHaveTextContent('45 points on the way')
		expect(screen.getByTestId('points-expiry')).toHaveTextContent('1 Jun 2027')
		expect(screen.getByText('Welcome gift')).toBeInTheDocument()
		expect(screen.getByText('−100')).toBeInTheDocument()
		expect(screen.getByText('+350')).toBeInTheDocument()
		expect(screen.getByRole('link', { name: 'Order #GC-12' })).toHaveAttribute('href', '/my/orders/GC-12')
		expect(screen.getByTestId('points-link')).toHaveAttribute('href', '/my/points')
	})

	it('shows nothing on the dashboard while the store has points off', async () => {
		rewardPoints.mockResolvedValue(acct({ on: false, balance: 0, pending: 0, entries: [] }))
		render(RewardPoints)
		await waitFor(() => expect(rewardPoints).toHaveBeenCalled())
		expect(screen.queryByTestId('reward-points')).toBeNull()
	})

	it('pages through the history on the points page', async () => {
		rewardPoints.mockResolvedValueOnce(acct({ total: 4 }))
		rewardPoints.mockResolvedValueOnce(acct({ total: 4, entries: [{ id: '0', kind: 'expire', points: -10, pending: false, reason: '', orderNo: null, createdAt: '2026-01-01T00:00:00Z' }] }))
		render(RewardPoints, { full: true })
		await fireEvent.click(await screen.findByTestId('points-more'))
		expect(rewardPoints).toHaveBeenLastCalledWith({ limit: 20, offset: 3 })
		expect(await screen.findByText('Expired')).toBeInTheDocument()
		await waitFor(() => expect(screen.queryByTestId('points-more')).toBeNull())
	})

	it('says so on the points page when the store gives none', async () => {
		rewardPoints.mockResolvedValue(acct({ on: false, balance: 0, pending: 0, entries: [] }))
		render(RewardPoints, { full: true })
		expect(await screen.findByTestId('points-empty')).toHaveTextContent('This shop does not give reward points.')
	})
})

describe('points at checkout', () => {
	it('asks to spend the whole balance and leaves the sum to the engine', async () => {
		rewardPoints.mockResolvedValue(acct())
		updateCart2.mockResolvedValue({ id: 'cart_1', points: 250 })
		getQuote.mockResolvedValue({ total: 900, points: { used: 100, amount: 100 } })
		render(PointsChoice, { quoted: null })
		expect(await screen.findByText('Use my reward points (250 points, worth ₹25)')).toBeInTheDocument()
		await fireEvent.click(screen.getByTestId('use-points'))
		await waitFor(() => expect(updateCart2).toHaveBeenCalledWith({ cartId: 'cart_1', points: 250 }))
		await waitFor(() => expect(screen.getByTestId('use-points')).toBeChecked())
		expect(getQuote).toHaveBeenCalledWith({ cartId: 'cart_1' })
	})

	it('shows what the quote says the points took', async () => {
		rewardPoints.mockResolvedValue(acct())
		cartState.cart = { id: 'cart_1', points: 250 }
		render(PointsChoice, { quoted: { used: 100, amount: 100 } })
		expect(await screen.findByTestId('points-quoted')).toHaveTextContent('100 points take ₹100 off this order.')
	})

	it('takes the points back off with the engine’s reason when the order cannot take them', async () => {
		rewardPoints.mockResolvedValue(acct())
		updateCart2.mockResolvedValueOnce({ id: 'cart_1', points: 250 }).mockResolvedValueOnce({ id: 'cart_1', points: null })
		getQuote.mockRejectedValue(new Error('at least 100 points must be spent at once; this order can take 40 of your 250'))
		render(PointsChoice)
		await fireEvent.click(await screen.findByTestId('use-points'))
		expect(await screen.findByTestId('points-refused')).toHaveTextContent(
			'At least 100 points must be spent at once; this order can take 40 of your 250.'
		)
		expect(updateCart2).toHaveBeenLastCalledWith({ cartId: 'cart_1', points: 0 })
		expect(screen.getByTestId('use-points')).not.toBeChecked()
	})

	// Ticked on an earlier visit, and no longer spendable when the shopper comes back: the engine
	// refuses every quote for a bag that still asks for them, and the tick is not drawn to undo it.
	it.each([
		['the balance went on another order', () => rewardPoints.mockResolvedValue(acct({ balance: 0 }))],
		['the store took the points’ value away', () => rewardPoints.mockResolvedValue(acct({ value: null }))],
		['the engine has points off', () => rewardPoints.mockResolvedValue(acct({ on: false }))],
		['the store switched points off', () => (store.plugins = {})],
		['the shopper is signed out', () => (userState.user = null)],
		['the balance cannot be read', () => rewardPoints.mockRejectedValue(new Error('offline'))]
	])('takes points off the bag when %s, so checkout is not stuck', async (_, arrange) => {
		arrange()
		cartState.cart = { id: 'cart_1', points: 250 }
		updateCart2.mockResolvedValue({ id: 'cart_1', points: null })
		render(PointsChoice)
		await waitFor(() => expect(updateCart2).toHaveBeenCalledWith({ cartId: 'cart_1', points: 0 }))
		await waitFor(() => expect(cartState.cart.points).toBeNull())
		expect(screen.queryByTestId('use-points')).toBeNull()
	})

	// The balance could not be read, so the points the shopper had chosen came off. Say so.
	const lose = () => {
		cartState.cart = { id: 'cart_1', points: 250 }
		updateCart2.mockResolvedValue({ id: 'cart_1', points: null })
		rewardPoints.mockRejectedValueOnce(new Error('offline'))
	}

	it('says the chosen points were not used, and offers them again without applying them', async () => {
		lose()
		rewardPoints.mockResolvedValue(acct())
		render(PointsChoice)
		expect(await screen.findByRole('alert')).toHaveTextContent(
			'Your reward points could not be used this time. They are still yours, and the total shown is without them.'
		)
		await fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
		expect(await screen.findByTestId('use-points')).not.toBeChecked()
		expect(screen.getByTestId('use-points')).toHaveFocus()
		expect(screen.queryByTestId('points-lost')).toBeNull()
		expect(updateCart2.mock.calls).toEqual([[{ cartId: 'cart_1', points: 0 }]])
	})

	it('keeps saying so while the balance still cannot be read', async () => {
		lose()
		rewardPoints.mockRejectedValue(new Error('offline'))
		render(PointsChoice)
		const first = await screen.findByRole('alert')
		await fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
		// Put in afresh, so a screen reader hears it again.
		await waitFor(() => expect(screen.getByRole('alert')).not.toBe(first))
		expect(rewardPoints).toHaveBeenCalledTimes(2)
		expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
	})

	it('waits to say the total is without points until the quote shown has none', async () => {
		lose()
		const view = render(PointsChoice, { quoted: { used: 100, amount: 100 } })
		await waitFor(() => expect(cartState.cart.points).toBeNull())
		await new Promise((r) => setTimeout(r, 0))
		expect(screen.queryByTestId('points-lost')).toBeNull()
		await view.rerender({ quoted: null })
		expect(await screen.findByTestId('points-lost')).toBeInTheDocument()
	})

	it('says nothing when no points were taken off', async () => {
		rewardPoints.mockRejectedValue(new Error('offline'))
		render(PointsChoice)
		await waitFor(() => expect(rewardPoints).toHaveBeenCalled())
		cartState.cart = { id: 'cart_1', points: 250 }
		updateCart2.mockRejectedValue(new Error('offline'))
		render(PointsChoice)
		await waitFor(() => expect(updateCart2).toHaveBeenCalled())
		await new Promise((r) => setTimeout(r, 0))
		expect(screen.queryByTestId('points-lost')).toBeNull()
	})

	it('waits for the bag on a fresh page, which loads after checkout mounts', async () => {
		rewardPoints.mockResolvedValue(acct({ balance: 0 }))
		updateCart2.mockResolvedValue({ id: 'cart_1', points: null })
		let loaded = () => {}
		cartState.cart = {}
		cartState.hasLoaded = new Promise<void>((r) => (loaded = r))
		render(PointsChoice)
		await waitFor(() => expect(rewardPoints).toHaveBeenCalled())
		cartState.cart = { id: 'cart_1', points: 250 }
		loaded()
		await waitFor(() => expect(updateCart2).toHaveBeenCalledWith({ cartId: 'cart_1', points: 0 }))
	})

	it('leaves the bag alone while the points can be spent, or when none were asked for', async () => {
		rewardPoints.mockResolvedValue(acct())
		cartState.cart = { id: 'cart_1', points: 250 }
		render(PointsChoice)
		expect(await screen.findByTestId('use-points')).toBeChecked()

		rewardPoints.mockResolvedValue(acct({ balance: 0 }))
		cartState.cart = { id: 'cart_1' }
		render(PointsChoice)
		await waitFor(() => expect(rewardPoints).toHaveBeenCalledTimes(2))
		await new Promise((r) => setTimeout(r, 0))
		expect(updateCart2).not.toHaveBeenCalled()
	})

	it('offers nothing to a guest, with the store’s points off, or without a value set', async () => {
		userState.user = null
		render(PointsChoice)
		expect(rewardPoints).not.toHaveBeenCalled()

		userState.user = { id: 'u1' }
		store.plugins = {}
		render(PointsChoice)
		expect(rewardPoints).not.toHaveBeenCalled()

		store.plugins = { rewardPoints: { active: true } }
		rewardPoints.mockResolvedValue(acct({ value: null }))
		render(PointsChoice)
		await waitFor(() => expect(rewardPoints).toHaveBeenCalled())
		expect(screen.queryByTestId('use-points')).toBeNull()
	})

	it('shows the quoted points in the summary and counts a zero total as paid', () => {
		const quote = {
			subtotal: 1000,
			shippingCharges: 0,
			discount: 0,
			coupon: null,
			tax: 0,
			taxIncluded: true,
			codCharges: 0,
			points: { used: 100, amount: 100 },
			total: 900
		}
		const figures = checkoutFigures(null, null, true, quote)
		expect(figures).toMatchObject({ points: { used: 100, amount: 100 }, total: 900 })
		render(PriceSummary, { ...figures, currencyCode: 'INR', shippingResolved: true })
		expect(screen.getByTestId('points-row')).toHaveTextContent('Reward points (100)')
		expect(screen.getByTestId('points-row')).toHaveTextContent('−₹100')
		expect(coveredByGiftCard(quote)).toBe(false)
		expect(coveredByGiftCard({ ...quote, points: { used: 1000, amount: 1000 }, total: 0 })).toBe(true)
		expect(coveredBy({ points: quote.points, giftCard: { last4: '1234', amount: 1 }, storeCredit: null })).toEqual(['Reward points', 'Gift card …1234'])
		expect(checkoutFigures(null, null, true, { ...quote, points: null }).points).toBeNull()
	})
})
