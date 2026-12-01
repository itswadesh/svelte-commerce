import { describe, it, expect } from 'vitest'

// Basic test to ensure the component can be imported
describe('ProductCard Component', () => {
	// The first import transforms the component's whole tree, about 20s cold; the rest reuse it.
	it('should be importable', async () => {
		const ProductCard = await import('$lib/components/product-catalogue/product-card.svelte')
		expect(ProductCard).toBeDefined()
		expect(ProductCard.default).toBeDefined()
	}, 60_000)

	it('should have proper component structure', async () => {
		const component = await import('$lib/components/product-catalogue/product-card.svelte')
		expect(component.default).toBeDefined()
		// Basic smoke test - component exists and has expected properties
		expect(typeof component.default).toBe('function')
	})
})
