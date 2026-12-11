import { describe, expect, it } from 'vitest'
import { pickCategory } from '$lib/components/product-catalogue/category-side-list'

describe('pickCategory', () => {
	const cats = [{ slug: 'men' }, { slug: 'women' }]
	it('opens the category the link names', () => expect(pickCategory(cats, 'women')?.slug).toBe('women'))
	it('falls back to the first for a missing or unknown one', () => {
		expect(pickCategory(cats, null)?.slug).toBe('men')
		expect(pickCategory(cats, 'gone')?.slug).toBe('men')
	})
	it('has nothing to open in a store with no categories', () => expect(pickCategory([], 'men')).toBeUndefined())
})
