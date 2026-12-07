import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'
import { page } from '$app/state'
import { giftWrapEstimate, giftWrapLabel } from '$lib/utils/gift-wrap'

// Gift wrapping by item (GoCommerce D433): a tick under each bag line, and how many of it.
const saved: { lineId: string; qty: number }[] = []
const cartState: { cart: any } = { cart: { id: 'cart_1' } }
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => cartState }))
vi.mock('$lib/core/services/index.js', () => ({
	cartService: {
		setLineGiftWrap: async ({ lineId, qty }: { lineId: string; qty: number }) => {
			saved.push({ lineId, qty })
			return { id: 'cart_1', lineItems: [{ id: lineId, qty: 3, giftWrapQty: qty }] }
		}
	}
}))
vi.mock('@misiki/kitcommerce-core', () => ({ toast: { error: vi.fn() } }))

const { default: LineGiftWrap } = await import('$lib/components/cart/line-gift-wrap.svelte')
const { default: GiftWrapChoice } = await import('$lib/components/checkout/gift-wrap-choice.svelte')

const store = (giftWrap: object) => ({ store: { currency: { code: 'INR' }, plugins: { giftWrap } } })

beforeEach(() => {
	saved.length = 0
	cartState.cart = { id: 'cart_1' }
})

describe('a bag line on a store that wraps by item', () => {
	it('wraps all of the line when ticked, then as many as the shopper picks', async () => {
		page.data = store({ active: true, price: 30, byOrder: false, byItem: true })
		const { rerender } = render(LineGiftWrap, { line: { id: '9', qty: 3, giftWrapQty: 0, title: 'Mug' } })
		expect(screen.getByText('₹30 each', { exact: false })).toBeTruthy()
		await fireEvent.click(screen.getByRole('checkbox', { name: 'Gift wrap Mug' }))
		expect(saved).toEqual([{ lineId: '9', qty: 3 }])

		await rerender({ line: { id: '9', qty: 3, giftWrapQty: 3, title: 'Mug' } })
		const many = screen.getByRole('combobox', { name: 'How many of Mug to gift wrap' }) as HTMLSelectElement
		expect(many.value).toBe('3')
		await fireEvent.change(many, { target: { value: '2' } })
		expect(saved.at(-1)).toEqual({ lineId: '9', qty: 2 })

		await fireEvent.click(screen.getByRole('checkbox', { name: 'Gift wrap Mug' }))
		expect(saved.at(-1)).toEqual({ lineId: '9', qty: 0 })
	})

	it('asks no "how many" for a single item', () => {
		page.data = store({ active: true, price: 30, byItem: true })
		render(LineGiftWrap, { line: { id: '9', qty: 1, giftWrapQty: 1, title: 'Mug' } })
		expect(screen.queryByRole('combobox')).toBeNull()
	})

	it('shows nothing where the store wraps whole orders only, or not at all', () => {
		page.data = store({ active: true, price: 30, byOrder: true, byItem: false })
		const a = render(LineGiftWrap, { line: { id: '9', qty: 2, title: 'Mug' } })
		expect(a.container.querySelector('[data-testid="line-gift-wrap"]')).toBeNull()
		a.unmount()
		page.data = store({ active: false })
		const b = render(LineGiftWrap, { line: { id: '9', qty: 2, title: 'Mug' } })
		expect(b.container.querySelector('[data-testid="line-gift-wrap"]')).toBeNull()
	})
})

describe('the whole-order tick', () => {
	it('is offered on a whole-order store, a store with both, and by an older connector', () => {
		for (const giftWrap of [{ active: true, price: 30, byOrder: true }, { active: true, price: 30, byOrder: true, byItem: true }, { active: true, price: 30 }]) {
			page.data = store(giftWrap)
			const r = render(GiftWrapChoice)
			expect(r.container.querySelector('[data-testid="gift-wrap"]')).not.toBeNull()
			r.unmount()
		}
	})

	it('is not offered on a store that wraps by item only', () => {
		page.data = store({ active: true, price: 30, byOrder: false, byItem: true })
		const r = render(GiftWrapChoice)
		expect(r.container.querySelector('[data-testid="gift-wrap"]')).toBeNull()
	})
})

describe('giftWrapEstimate', () => {
	const cart = { lineItems: [{ qty: 3, giftWrapQty: 2 }, { qty: 1, giftWrapQty: 0 }, { qty: 2, giftWrapQty: 5 }] }
	it("adds the store's price for each wrapped item, never more than a line holds", () => {
		expect(giftWrapEstimate(cart, { active: true, byItem: true, price: 30 })).toBe(120)
	})
	it('is nothing when no item is wrapped, or the store does not wrap by item', () => {
		expect(giftWrapEstimate({ lineItems: [{ qty: 2 }] }, { active: true, byItem: true, price: 30 })).toBeNull()
		expect(giftWrapEstimate(cart, { active: true, byOrder: true, price: 30 })).toBeNull()
		expect(giftWrapEstimate(cart, { active: false })).toBeNull()
	})
})

describe('giftWrapLabel', () => {
	it('says all, some or nothing', () => {
		expect(giftWrapLabel({ qty: 3, giftWrapQty: 3 })).toBe('Gift wrap')
		expect(giftWrapLabel({ qty: 3, giftWrapQty: 2 })).toBe('Gift wrap 2 of 3')
		expect(giftWrapLabel({ qty: 3, giftWrapQty: 0 })).toBe('')
		expect(giftWrapLabel({ qty: 3 })).toBe('')
	})
})
