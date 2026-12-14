import { expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/svelte'
import MixQuantity from '../src/routes/(www)/products/[slug]/components/mix-quantity.svelte'

// A product sold as a mix (GoCommerce D554) hides the option pills, so a stepper is where the shopper
// chooses a flavour, and the gallery has to follow it to that flavour's own picture.

const variants: any[] = [
	{ id: '1', title: 'Saffron Sandal', price: 10, stock: 12, manageInventory: true, images: '/a.jpg' },
	{ id: '2', title: 'Champa', price: 10, stock: 12, manageInventory: true, images: '/b.jpg' }
]
const productState: any = { selectedVariant: variants[0] }
vi.mock('$lib/core/composables/index.js', () => ({ useProductState: () => productState }))
// jsdom has no Web Animations; the count's fade needs one.
Element.prototype.animate ??= (() => ({ finished: Promise.resolve(), cancel() {}, onfinish: null })) as any

it('selects the variant a stepper is pressed for, so its picture shows', async () => {
	render(MixQuantity, { productId: 'p1', variants, min: 2, currency: 'INR' })
	await fireEvent.click(screen.getByRole('button', { name: 'More Champa' }))
	expect(productState.selectedVariant.id).toBe('2')
	await fireEvent.click(screen.getByRole('button', { name: 'More Saffron Sandal' }))
	expect(productState.selectedVariant.id).toBe('1')
})
