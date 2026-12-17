import { describe, expect, it } from 'vitest'
import { themeOptions } from '../src/lib/composer/theme-options'

describe('the header menu setting (GoCommerce D589)', () => {
	it('keeps the menu beside the logo unless the store chooses the centre', () => {
		expect(themeOptions(null).header_menu_align).toBe('left')
		expect(themeOptions({ header_menu_align: 'right' }).header_menu_align).toBe('left')
		expect(themeOptions({ header_menu_align: 'center' }).header_menu_align).toBe('center')
	})
})
