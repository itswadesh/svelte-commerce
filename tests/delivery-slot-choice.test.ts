import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'

// Delivery slots (GoCommerce D435): the open slots for the bag's PIN code, chosen and kept with the bag.
const slot = { date: '2026-12-08', window: '09:00-12:00', label: 'Tue 8 Dec, 09:00–12:00' }
const later = { date: '2026-12-08', window: '12:00-15:00', label: 'Tue 8 Dec, 12:00–15:00' }
const saved: any[] = []
let offer: any = { required: true, slots: [slot, later] }
const cartState: { cart: any } = { cart: {} }
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => cartState }))
vi.mock('$lib/core/services/index.js', () => ({
	checkoutService: { getDeliverySlots: async () => offer },
	cartService: {
		updateCart2: async ({ deliverySlot }: { deliverySlot: any }) => {
			saved.push(deliverySlot)
			return { ...cartState.cart, deliverySlot: deliverySlot ? { ...deliverySlot, label: slot.label } : null }
		}
	}
}))
vi.mock('@misiki/kitcommerce-core', () => ({ toast: { error: vi.fn() } }))
vi.mock('$lib/motion', () => ({ fade: () => ({ duration: 0 }) }))

const { default: DeliverySlotChoice } = await import('$lib/components/checkout/delivery-slot-choice.svelte')
const { slotOffer, slotBlocker } = await import('$lib/checkout/delivery-slots.svelte')

beforeEach(() => {
	saved.length = 0
	offer = { required: true, slots: [slot, later] }
	cartState.cart = { id: 'cart_1', shippingAddress: { zip: '560001' } }
})

describe('the delivery slot picker', () => {
	it('offers the open windows by day and keeps the one chosen with the bag', async () => {
		render(DeliverySlotChoice)
		await screen.findByText('Choose a delivery slot')
		expect(screen.getByText('Tue 8 Dec')).toBeTruthy()
		expect(slotBlocker(cartState.cart.deliverySlot)).toBe('Choose a delivery slot to continue.')
		await fireEvent.click(screen.getByRole('radio', { name: slot.label }))
		expect(saved).toEqual([{ date: slot.date, window: slot.window }])
		expect(slotBlocker(cartState.cart.deliverySlot)).toBe('')
	})

	it('says so when every slot is taken, and holds the order back', async () => {
		offer = { required: true, slots: [] }
		render(DeliverySlotChoice)
		await screen.findByText('Every delivery slot for this PIN code is taken', { exact: false })
		expect(slotBlocker(null)).toContain('taken')
		expect(slotBlocker(null, true)).toBe('')
	})

	it('lets go of a slot the address no longer has', async () => {
		cartState.cart.deliverySlot = { date: '2026-12-07', window: '09:00-12:00' }
		render(DeliverySlotChoice)
		await waitFor(() => expect(saved).toEqual([null]))
	})

	it('draws nothing where the store has no slots', async () => {
		offer = { required: false, slots: [] }
		render(DeliverySlotChoice)
		await waitFor(() => expect(slotOffer.loaded).toBe(true))
		expect(screen.queryByText('Choose a delivery slot')).toBeNull()
		expect(slotBlocker(null)).toBe('')
	})
})

// The WhatsApp /order page (D255) builds the bag and hands it to the same checkout, so its orders
// meet the same picker before Order on WhatsApp places them: nothing reaches the engine without
// the chance to choose a slot.
describe('the /order page', () => {
	it('goes on to the checkout whose payment step offers the slots, in both layouts', async () => {
		const { readFileSync } = await import('node:fs')
		const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
		expect(read('../src/routes/(www)/order/+page.svelte')).toContain("goto('/checkout/address')")
		const pay = read('../src/routes/(www)/checkout/payment/payment.svelte')
		expect(pay.match(/<DeliverySlotChoice \/>/g)?.length).toBe(2)
		expect(pay).toContain('slotBlocker(')
	})
})
