import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'

// Store credit (GoCommerce D488): the balance and its history in the account, a tick to use it at
// checkout, and what it paid in the price summary.

const storeCredit = vi.fn()
const updateCart2 = vi.fn()
const cartState: { cart: any } = { cart: { id: 'cart_1' } }
const userState: { user: any } = { user: { id: 'u1' } }
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => cartState, getUserState: () => userState }))
vi.mock('$lib/core/services/index.js', () => ({ userService: { storeCredit }, cartService: { updateCart2 } }))
vi.mock('@misiki/kitcommerce-core', () => ({ toast: { error: vi.fn() } }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))
vi.mock('$app/state', () => ({ page: { data: { store: { currency: { code: 'INR' } } } } }))
vi.mock('$lib/core/utils', () => ({ formatPrice: (n: number) => `₹${n}`, cn: (...c: unknown[]) => c.filter(Boolean).join(' ') }))

const { default: StoreCredit } = await import('$lib/components/account/store-credit.svelte')
const { default: StoreCreditChoice } = await import('$lib/components/checkout/store-credit-choice.svelte')
const { default: PriceSummary } = await import('$lib/components/checkout/price-summary.svelte')
const { checkoutFigures, coveredByGiftCard } = await import('$lib/utils/price')

const entries = [
	{ id: '2', kind: 'spend', amount: -100, reason: '', orderNo: 'GC-12', createdAt: '2026-12-05T10:00:00Z' },
	{ id: '1', kind: 'issue', amount: 350, reason: 'Sorry about the late parcel', orderNo: null, createdAt: '2026-12-01T10:00:00Z' }
]

beforeEach(() => {
	storeCredit.mockReset()
	updateCart2.mockReset()
	cartState.cart = { id: 'cart_1' }
	userState.user = { id: 'u1' }
})

describe('store credit in the account', () => {
	it('shows the balance and each entry, signed', async () => {
		storeCredit.mockResolvedValue({ on: true, balance: 250, currency: 'INR', entries })
		render(StoreCredit)
		expect(await screen.findByTestId('store-credit-balance')).toHaveTextContent('₹250')
		expect(screen.getByText('Used on an order')).toBeInTheDocument()
		expect(screen.getByText('Sorry about the late parcel')).toBeInTheDocument()
		expect(screen.getByText('−₹100')).toBeInTheDocument()
		expect(screen.getByText('+₹350')).toBeInTheDocument()
		expect(screen.getByText(/Order #GC-12/)).toBeInTheDocument()
	})

	it.each([
		['the store has it off', { on: false, balance: 0, currency: '', entries: [] }],
		['there has never been any', { on: true, balance: 0, currency: 'INR', entries: [] }]
	])('shows nothing when %s', async (_, credit) => {
		storeCredit.mockResolvedValue(credit)
		render(StoreCredit)
		await waitFor(() => expect(storeCredit).toHaveBeenCalled())
		expect(screen.queryByTestId('store-credit')).toBeNull()
	})
})

describe('store credit at checkout', () => {
	it('offers the balance to a signed-in shopper and keeps the choice with the bag', async () => {
		storeCredit.mockResolvedValue({ on: true, balance: 250, currency: 'INR', entries })
		updateCart2.mockResolvedValue({ id: 'cart_1', storeCredit: 250 })
		render(StoreCreditChoice)
		expect(await screen.findByText('Use store credit (₹250 available)')).toBeInTheDocument()
		await fireEvent.click(screen.getByTestId('use-store-credit'))
		expect(updateCart2).toHaveBeenCalledWith({ cartId: 'cart_1', storeCredit: 250 })
		await waitFor(() => expect(screen.getByTestId('use-store-credit')).toBeChecked())
		updateCart2.mockResolvedValue({ id: 'cart_1', storeCredit: null })
		await fireEvent.click(screen.getByTestId('use-store-credit'))
		expect(updateCart2).toHaveBeenLastCalledWith({ cartId: 'cart_1', storeCredit: 0 })
	})

	it('offers nothing to a guest, or with no balance', async () => {
		userState.user = null
		render(StoreCreditChoice)
		expect(storeCredit).not.toHaveBeenCalled()
		userState.user = { id: 'u1' }
		storeCredit.mockResolvedValue({ on: true, balance: 0, currency: 'INR', entries })
		render(StoreCreditChoice)
		await waitFor(() => expect(storeCredit).toHaveBeenCalled())
		expect(screen.queryByTestId('use-store-credit')).toBeNull()
	})

	it('shows what the quote says it paid, and counts a zero total as paid', () => {
		const quote = {
			subtotal: 1000,
			shippingCharges: 0,
			discount: 0,
			coupon: null,
			tax: 0,
			taxIncluded: true,
			codCharges: 0,
			storeCredit: 250,
			total: 750
		}
		const figures = checkoutFigures(null, null, true, quote)
		expect(figures).toMatchObject({ storeCredit: 250, total: 750 })
		render(PriceSummary, { ...figures, currencyCode: 'INR', shippingResolved: true })
		expect(screen.getByTestId('store-credit-row')).toHaveTextContent('Store credit')
		expect(screen.getByTestId('store-credit-row')).toHaveTextContent('−₹250')
		expect(coveredByGiftCard(quote)).toBe(false)
		expect(coveredByGiftCard({ ...quote, storeCredit: 1000, total: 0 })).toBe(true)
		expect(checkoutFigures(null, null, true, { ...quote, storeCredit: null }).storeCredit).toBeNull()
	})
})
