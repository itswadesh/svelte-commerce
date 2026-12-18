import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { showsBottomBar } from '../src/lib/utils/bottom-bar'

describe('mobile bottom bar shows on the home page only', () => {
	it('renders on /', () => {
		expect(showsBottomBar('/', true)).toBe(true)
		expect(showsBottomBar('', true)).toBe(true)
	})
	it.each(['/products', '/products/some-shirt', '/cart', '/checkout', '/checkout/payment', '/search', '/collections/x', '/my/orders', '/page/about', '/en'])(
		'does not render on %s',
		(p) => expect(showsBottomBar(p, true)).toBe(false)
	)
	it('stays off when the store turned the bar off', () => {
		expect(showsBottomBar('/', false)).toBe(false)
	})
	it('the layout uses the helper, so --bottom-bar-space is only set with the bar', () => {
		const src = readFileSync('src/routes/(www)/+layout.svelte', 'utf8')
		expect(src).toContain('showsBottomBar(page.url.pathname, options.mobile_bottom_bar)')
	})
})
