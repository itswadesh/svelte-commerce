import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/svelte'

const state = vi.hoisted(() => ({ page: { data: {} as Record<string, unknown> } }))
vi.mock('$app/state', () => state)
vi.mock('$lib/core/composables/index.js', () => ({ useProductState: () => ({}) }))

import Meta from '../src/routes/(www)/products/[slug]/components/product-meta-data-section.svelte'

const shown = (metadata: Record<string, unknown>) => {
	state.page.data = { product: { metadata } }
	const { container } = render(Meta)
	return [...container.querySelectorAll('.edp-meta-item')].map(
		(el) => `${el.querySelector('.edp-meta-key')?.textContent}: ${el.querySelector('.edp-meta-val')?.textContent?.trim()}`
	)
}

// A clothing store saw "Bookable: false" and an empty "Warranty months" under every description
// (a store's report, 10 Dec 2026).
describe('product attributes', () => {
	it('leaves out the engine fields, empty values and a plain no', () => {
		expect(
			shown({ bookable: false, warranty_months: '', taxonomy_gid: 212, min_quantity: 2, fabric: 'Rayon', lining: '', washable: false, pockets: 2 })
		).toEqual(['Fabric: Rayon', 'Pockets: 2'])
		expect(shown({ bookable: true, warranty_months: 0 })).toEqual([])
	})

	it('reads a warranty as months, only when there is one', () => {
		expect(shown({ warranty_months: 12 })).toEqual(['Warranty: 12 months'])
		expect(shown({ warranty_months: '1' })).toEqual(['Warranty: 1 month'])
	})

	it('leaves the manufacturing and expiry months to their own line, which follows the variant (D551)', () => {
		expect(shown({ manufactured: '2026-01', expires: '2027-01', fabric: 'Rayon' })).toEqual(['Fabric: Rayon'])
	})

	it('keeps a store\'s own yes', () => {
		expect(shown({ handmade: true })).toEqual(['Handmade: true'])
	})
})
